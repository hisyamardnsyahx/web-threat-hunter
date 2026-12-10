FROM ghcr.io/astral-sh/uv:python3.11-bookworm-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app
COPY pyproject.toml uv.lock ./
RUN uv sync --no-dev --no-install-project \
    && uv run python -m playwright install --with-deps chromium
COPY src ./src
RUN uv sync --no-dev --offline

CMD ["uv", "run", "judolhunter-browser-worker", "worker"]
