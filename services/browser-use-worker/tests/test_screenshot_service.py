from __future__ import annotations

from botocore.exceptions import ClientError

from judolhunter_browser_worker.screenshot_service import _ensure_bucket


class _S3Client:
    def __init__(self) -> None:
        self.created: list[str] = []

    def head_bucket(self, Bucket: str) -> None:
        raise ClientError({"Error": {"Code": "NoSuchBucket"}}, "HeadBucket")

    def create_bucket(self, Bucket: str) -> None:
        self.created.append(Bucket)


def test_ensure_bucket_creates_missing_bucket() -> None:
    client = _S3Client()

    _ensure_bucket(client, "evidence-screenshots")

    assert client.created == ["evidence-screenshots"]
