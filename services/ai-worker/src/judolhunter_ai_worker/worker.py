from __future__ import annotations

import asyncio
import json
import logging
import os
from typing import Any

from redis.asyncio import Redis
from redis.exceptions import TimeoutError as RedisTimeoutError

from .agent_runtime import AgentKind, AgentRuntimeClient
from .api_client import JudolHunterApiClient
from .classifier import classify_page_with_llm
from .evidence_extractor import extract_payment_evidence_with_llm
from .schemas import AIWorkerSettings

logger = logging.getLogger(__name__)


async def run_worker_loop() -> None:
    await asyncio.gather(run_worker_loop_for("classifier"), run_worker_loop_for("extractor"))


async def run_worker_loop_for(kind: AgentKind) -> None:
    settings = AIWorkerSettings.from_env(dict(os.environ))
    api_client = JudolHunterApiClient(settings)
    redis = Redis.from_url(settings.redis_url, decode_responses=True)
    runtime = AgentRuntimeClient(settings, kind)
    await runtime.heartbeat(force=True)
    queue_names = {
        "classifier": ["judolhunter:classification:jobs"],
        "extractor": ["judolhunter:extraction:jobs"],
        "reporter": ["judolhunter:report:jobs"],
    }[kind]
    while True:
        await runtime.heartbeat()
        try:
            task = await redis.blpop(queue_names, timeout=15)
        except RedisTimeoutError:
            logger.debug("Redis BLPOP timed out with no %s job available", kind)
            continue
        except Exception:
            logger.exception("Redis read failed; retrying AI worker in 5 seconds")
            await asyncio.sleep(5)
            continue
        if task is None:
            continue
        try:
            queue_name, raw_payload = task
            payload = _decode_payload(raw_payload)
            started_at = await runtime.job_started(payload)
            if kind == "classifier":
                result = await classify_page_with_llm(settings=settings, **_classification_input(payload))
                await redis.lpush(f"{queue_name}:results", result.model_dump_json())
                await api_client.post_classification_result(payload, result, "classifier-agent")
                await runtime.job_completed(payload, started_at)
            elif kind == "extractor":
                result = await extract_payment_evidence_with_llm(
                    payload.get("url", ""),
                    payload.get("visible_text", ""),
                    settings,
                )
                await redis.lpush(f"{queue_name}:results", result.model_dump_json())
                await api_client.post_extraction_result(payload, result, "extractor-agent")
                await runtime.job_completed(payload, started_at)
            else:
                await redis.lpush(f"{queue_name}:results", json.dumps({"stored": True, "payload": payload}))
                await runtime.job_completed(payload, started_at)
        except Exception:
            logger.exception("AI job failed")


def _decode_payload(raw_payload: str) -> dict[str, Any]:
    payload = json.loads(raw_payload)
    if "data" in payload and isinstance(payload["data"], dict):
        return payload["data"]
    return payload


def _classification_input(payload: dict[str, Any]) -> dict[str, Any]:
    return {
        "url": str(payload.get("url", "")),
        "title": str(payload.get("title", "")),
        "meta_description": str(payload.get("meta_description", "")),
        "visible_text": str(payload.get("visible_text", "")),
        "links": payload.get("links") if isinstance(payload.get("links"), list) else [],
        "buttons": payload.get("buttons") if isinstance(payload.get("buttons"), list) else [],
        "payment_indicators": payload.get("payment_indicators")
        if isinstance(payload.get("payment_indicators"), list)
        else [],
        "gambling_indicators": payload.get("gambling_indicators")
        if isinstance(payload.get("gambling_indicators"), list)
        else [],
        "exa_context": str(payload.get("exa_context", "")),
    }


def run_worker_loop_sync() -> None:
    asyncio.run(run_worker_loop())


def run_worker_loop_for_sync(kind: AgentKind) -> None:
    asyncio.run(run_worker_loop_for(kind))
