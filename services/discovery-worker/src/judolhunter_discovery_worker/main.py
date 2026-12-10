from __future__ import annotations

import asyncio
import json
import logging

import typer
from dotenv import load_dotenv

from .discovery_agent import DiscoveryAgent
from .query_builder import build_query_variations
from .worker import run_worker_loop_sync

app = typer.Typer(help="GamblingSweep Exa discovery worker")


@app.command()
def queries(keyword: str) -> None:
    """Print Exa query variations for a keyword."""

    typer.echo(json.dumps(build_query_variations(keyword), indent=2))


@app.command()
def discover(keyword: str, search_mode: str = "auto", max_results: int = 20) -> None:
    """Run Exa discovery for one keyword."""

    load_dotenv()
    results = asyncio.run(DiscoveryAgent().discover(keywords=[keyword], search_mode=search_mode, max_results=max_results))
    typer.echo(json.dumps([item.model_dump() for item in results], indent=2))


@app.command()
def worker() -> None:
    """Run the Redis worker loop."""

    load_dotenv()
    logging.basicConfig(level=logging.INFO, format="%(levelname)s:%(name)s:%(message)s")
    run_worker_loop_sync()
