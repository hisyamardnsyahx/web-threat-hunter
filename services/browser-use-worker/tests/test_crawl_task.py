from __future__ import annotations

from judolhunter_browser_worker.crawl_task import build_crawl_task, build_synthetic_account
from judolhunter_browser_worker.schemas import CrawlJob


def test_synthetic_account_is_unique_and_non_sensitive() -> None:
    first = build_synthetic_account()
    second = build_synthetic_account()

    assert first.username != second.username
    assert first.email != second.email
    assert first.phone != second.phone
    assert first.email.endswith("@example.com")
    assert first.phone.startswith("08")
    assert first.phone.isdigit()
    assert first.bank_account_number.isdigit()
    assert len(first.account_holder_name) > 2
    assert len(first.username) <= 15


def test_crawl_task_embeds_unique_synthetic_account_data() -> None:
    job = CrawlJob(
        investigationId="inv_1",
        targetId="target_1",
        url="https://example.com/home?register",
        depth=1,
    )

    first_task = build_crawl_task(job, max_pages_per_domain=5)
    second_task = build_crawl_task(job, max_pages_per_domain=5)

    assert first_task != second_task
    assert "Instead of generating synthetic data yourself, use this pre-generated unique identity" in first_task
    assert "- Discovery intent:" in first_task

def test_crawl_task_uses_job_url_as_primary_target() -> None:
    job = CrawlJob(
        investigationId="inv_1",
        targetId="target_1",
        url="https://dynamic-investigation.example/path?case=42",
        depth=1,
    )

    task = build_crawl_task(job, max_pages_per_domain=5)

    assert "TARGET_URL=https://dynamic-investigation.example/path?case=42" in task
    assert "https://northislandexplorer.store/" not in task

def test_crawl_task_requests_final_json_report() -> None:
    job = CrawlJob(
        investigationId="inv_1",
        targetId="target_1",
        url="https://example.com",
        depth=1,
    )

    task = build_crawl_task(job, max_pages_per_domain=5)

    assert "# OUTPUT REQUIREMENTS" in task
    assert "PaymentReconReport" in task
    assert "structured output" in task
    assert '"site_information"' not in task

def test_crawl_task_limits_browser_use_to_minimum_e2e_evidence() -> None:
    job = CrawlJob(
        investigationId="inv_1",
        targetId="target_1",
        url="https://example.com",
        depth=1,
    )

    task = build_crawl_task(job, max_pages_per_domain=5)

    assert "## COMPLETION RULE" in task
    assert "Stop immediately" in task
    assert "Do not use file actions" in task
    assert "done action `data` field" in task
    assert "Do not put the report in `text`" in task
    assert "Use the screenshot action" in task
    assert "done.data" in task
    assert "dropdown_options" in task
    assert "select_dropdown" in task
    assert "Open the first relevant page" in task
    assert "Open every relevant page" not in task
