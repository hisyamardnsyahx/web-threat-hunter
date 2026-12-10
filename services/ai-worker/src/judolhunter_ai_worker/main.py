from __future__ import annotations

import json
import os
import asyncio

import typer
from dotenv import load_dotenv

from .classifier import classify_page, classify_page_with_llm
from .evidence_extractor import extract_payment_evidence, extract_payment_evidence_with_llm
from .schemas import AIWorkerSettings
from .worker import run_worker_loop_for_sync, run_worker_loop_sync

app = typer.Typer(help="GamblingSweep AI classification and extraction worker")


@app.command()
def extract(url: str, text: str) -> None:
    """Run regex payment evidence extraction for one text blob."""

    load_dotenv()
    typer.echo(extract_payment_evidence(url, text).model_dump_json(indent=2))


@app.command()
def extract_ai(url: str, text: str) -> None:
    """Run LLM-backed payment extraction when configured, with deterministic fallback."""

    load_dotenv()
    settings = AIWorkerSettings.from_env(dict(os.environ))
    result = asyncio.run(extract_payment_evidence_with_llm(url, text, settings))
    typer.echo(result.model_dump_json(indent=2))


@app.command()
def classify(payload_json: str) -> None:
    """Run deterministic classification from a JSON payload."""

    load_dotenv()
    payload = json.loads(payload_json)
    typer.echo(classify_page(**payload).model_dump_json(indent=2))


@app.command()
def classify_ai(payload_json: str) -> None:
    """Run LLM-backed classification when configured, with deterministic fallback."""

    load_dotenv()
    settings = AIWorkerSettings.from_env(dict(os.environ))
    payload = json.loads(payload_json)
    result = asyncio.run(classify_page_with_llm(settings=settings, **payload))
    typer.echo(result.model_dump_json(indent=2))


@app.command()
def worker() -> None:
    """Run the Redis worker loop."""

    load_dotenv()
    run_worker_loop_sync()


@app.command()
def classifier_worker() -> None:
    """Run only the classifier agent worker loop."""

    load_dotenv()
    run_worker_loop_for_sync("classifier")


@app.command()
def extractor_worker() -> None:
    """Run only the extractor agent worker loop."""

    load_dotenv()
    run_worker_loop_for_sync("extractor")


@app.command()
def reporter_worker() -> None:
    """Run only the reporter agent worker loop."""

    load_dotenv()
    run_worker_loop_for_sync("reporter")
