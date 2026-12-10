from __future__ import annotations

import asyncio
import json
import logging
import os

import typer
from dotenv import load_dotenv

from .browser_agent import run_browser_use_crawl
from .schemas import BrowserWorkerSettings, CrawlJob
from .worker import run_worker_loop_sync

app = typer.Typer(help="GamblingSweep Browser Use worker")


def _settings() -> BrowserWorkerSettings:
    load_dotenv()
    return BrowserWorkerSettings.from_env(dict(os.environ))


@app.command()
def crawl(
    url: str = typer.Option(..., help="Target URL to crawl"),
    target_id: str = typer.Option(..., help="Target ID"),
    investigation_id: str = typer.Option(..., help="Investigation ID"),
    depth: int = typer.Option(1, min=0, max=5, help="Crawl depth"),
) -> None:
    """Run a single Browser Use crawl from CLI and print structured JSON."""

    settings = _settings()
    job = CrawlJob(investigationId=investigation_id, targetId=target_id, url=url, depth=depth)
    result = asyncio.run(run_browser_use_crawl(job, settings))
    typer.echo(result.model_dump_json(indent=2))


@app.command()
def worker() -> None:
    """Run the Redis worker loop for CRAWL_JOB payloads."""

    logging.basicConfig(level=logging.INFO)
    run_worker_loop_sync(_settings())


@app.command()
def validate_url(url: str) -> None:
    """Validate a crawl URL without launching a browser."""

    from .url_guard import validate_public_url

    result = validate_public_url(url)
    typer.echo(json.dumps(result.__dict__, indent=2))
