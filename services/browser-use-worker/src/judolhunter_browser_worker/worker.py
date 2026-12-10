from __future__ import annotations

import asyncio
import json
import logging
from typing import Any

from redis.asyncio import Redis

from .agent_runtime import AgentRuntimeClient
from .api_client import JudolHunterApiClient
from .browser_agent import run_browser_use_crawl
from .schemas import BrowserWorkerSettings, CrawlJob


QUEUE_KEY = "judolhunter:crawl:jobs"
logger = logging.getLogger(__name__)


async def run_worker_loop(settings: BrowserWorkerSettings) -> None:
    """Run a simple Redis list worker loop for crawl jobs."""

    redis = Redis.from_url(settings.redis_url, decode_responses=True)
    api = JudolHunterApiClient(settings)
    runtime = AgentRuntimeClient(settings)
    await runtime.heartbeat(force=True)
    while True:
        await runtime.heartbeat()
        try:
            task = await redis.blpop(QUEUE_KEY, timeout=15)
        except Exception:
            logger.exception("Redis read failed; retrying crawl worker in 5 seconds")
            await asyncio.sleep(5)
            continue
        if task is None:
            continue
        _, raw_payload = task
        try:
            payload = _decode_payload(raw_payload)
            job = CrawlJob.model_validate(payload)
            logger.info("Processing crawl job for target %s", job.target_id)
            started_at = await runtime.job_started(job.investigation_id, job.target_id)
            result = await run_browser_use_crawl(job, settings)
            if not await api.post_crawl_result(job, result):
                await runtime.job_failed(
                    job.investigation_id,
                    job.target_id,
                    started_at,
                    "crawl result was rejected by the API",
                )
                continue
            await redis.lpush(f"{QUEUE_KEY}:results", result.model_dump_json())
            await runtime.job_completed(job.investigation_id, job.target_id, started_at)
        except Exception:
            logger.exception("Crawl job failed")


def _decode_payload(raw_payload: str) -> dict[str, Any]:
    payload = json.loads(raw_payload)
    if "data" in payload and isinstance(payload["data"], dict):
        return payload["data"]
    return payload


def run_worker_loop_sync(settings: BrowserWorkerSettings) -> None:
    asyncio.run(run_worker_loop(settings))
