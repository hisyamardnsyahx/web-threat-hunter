from __future__ import annotations

import base64
import hashlib
from pathlib import Path

import boto3
from botocore.exceptions import ClientError

from .schemas import BrowserWorkerSettings, CrawlJob


class ScreenshotService:
    """Store Browser Use screenshots locally or in S3-compatible storage."""

    def __init__(self, settings: BrowserWorkerSettings) -> None:
        self.settings = settings
        self.local_dir = Path(settings.local_screenshot_dir)
        self.local_dir.mkdir(parents=True, exist_ok=True)

    def store_base64(self, job: CrawlJob, screenshot_base64: str | None) -> tuple[str, str]:
        """Persist base64 screenshot bytes and return storage URL plus SHA-256 hash."""

        if not screenshot_base64:
            return "", ""

        image_bytes = base64.b64decode(screenshot_base64)
        file_hash = hashlib.sha256(image_bytes).hexdigest()
        filename = f"{job.investigation_id}_{job.target_id}_{file_hash[:12]}.png"
        local_path = self.local_dir / filename
        local_path.write_bytes(image_bytes)

        if self.settings.s3_endpoint and self.settings.s3_access_key and self.settings.s3_secret_key:
            client = boto3.client(
                "s3",
                endpoint_url=self.settings.s3_endpoint,
                aws_access_key_id=self.settings.s3_access_key,
                aws_secret_access_key=self.settings.s3_secret_key,
                region_name=self.settings.s3_region,
            )
            _ensure_bucket(client, self.settings.browser_screenshot_bucket)
            key = f"{job.investigation_id}/{job.target_id}/{filename}"
            client.put_object(
                Bucket=self.settings.browser_screenshot_bucket,
                Key=key,
                Body=image_bytes,
                ContentType="image/png",
            )
            return f"s3://{self.settings.browser_screenshot_bucket}/{key}", file_hash

        return str(local_path.resolve()), file_hash


def _ensure_bucket(client: object, bucket: str) -> None:
    try:
        client.head_bucket(Bucket=bucket)
    except ClientError as exc:
        error_code = exc.response.get("Error", {}).get("Code")
        if error_code not in {"404", "NoSuchBucket", "NotFound"}:
            raise
        client.create_bucket(Bucket=bucket)
