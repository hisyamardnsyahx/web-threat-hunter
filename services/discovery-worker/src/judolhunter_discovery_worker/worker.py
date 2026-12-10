from __future__ import annotations

import asyncio
import json
import logging
import os
from typing import Any

from redis.asyncio import Redis
from redis.exceptions import TimeoutError as RedisTimeoutError

from .agent_runtime import AgentRuntimeClient
from .api_client import JudolHunterApiClient
from .discovery_agent import DiscoveryAgent
from .schemas import DiscoveryJob, DiscoveryWorkerSettings

QUEUE_KEY = "judolhunter:discovery:jobs"
logger = logging.getLogger(__name__)


async def run_worker_loop() -> None:
    settings = DiscoveryWorkerSettings.from_env(os.environ)
    redis = Redis.from_url(settings.redis_url, decode_responses=True)
    agent = DiscoveryAgent()
    api = JudolHunterApiClient(settings)
    runtime = AgentRuntimeClient(settings)
    await runtime.heartbeat(force=True)
    while True:
        await runtime.heartbeat()
        try:
            task = await redis.blpop(QUEUE_KEY, timeout=15)
        except RedisTimeoutError:
            logger.debug("Redis BLPOP timed out with no discovery job available")
            continue
        except Exception:
            logger.exception("Redis read failed; retrying discovery worker in 5 seconds")
            await asyncio.sleep(5)
            continue
        if task is None:
            continue
        _, raw_payload = task
        try:
            payload = _decode_payload(raw_payload)
            job = DiscoveryJob.model_validate(payload)
            logger.info("Processing discovery job for investigation %s", job.investigation_id)
            started_at = await runtime.job_started(job.investigation_id)
            results = await agent.discover(
                keywords=job.keywords,
                search_mode=job.search_mode,
                max_results=job.max_results,
            )
            logger.info("Discovery job %s produced %s result(s)", job.investigation_id, len(results))
            await api.post_discovery_results(job, results)
            await redis.lpush(f"{QUEUE_KEY}:results", json.dumps([item.model_dump() for item in results]))
            await runtime.job_completed(job.investigation_id, started_at, len(results))
        except Exception:
            logger.exception("Discovery job failed")


def _decode_payload(raw_payload: str) -> dict[str, Any]:
    payload = json.loads(raw_payload)
    if "data" in payload and isinstance(payload["data"], dict):
        return payload["data"]
    return payload


def run_worker_loop_sync() -> None:
    asyncio.run(run_worker_loop())
