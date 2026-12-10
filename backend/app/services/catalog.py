"""Product catalog download from S3.

products.json is not in git (the repo is public). The deployed backend downloads
it at startup from SNAPSCAN_CATALOG_S3_URI (s3://bucket/key). Local dev either
sets the same variable or keeps a copy at backend/products.json, fetched with
scripts/fetch_catalog.py.
"""

import json
import logging
import os
from pathlib import Path
from typing import Optional, Tuple

import boto3

log = logging.getLogger(__name__)

CATALOG_URI_ENV = "SNAPSCAN_CATALOG_S3_URI"


def parse_s3_uri(uri: str) -> Tuple[str, str]:
    """Split s3://bucket/key into (bucket, key)."""
    if not uri.startswith("s3://"):
        raise ValueError(f"{CATALOG_URI_ENV} must start with s3://, got {uri!r}")
    bucket, _, key = uri[len("s3://") :].partition("/")
    if not bucket or not key:
        raise ValueError(f"{CATALOG_URI_ENV} must be s3://bucket/key, got {uri!r}")
    return bucket, key


def fetch_catalog(uri: str, dest: Path, s3_client=None) -> int:
    """Download the catalog at uri to dest and return its product count.

    The body is validated as a JSON array before dest is replaced, so a bad
    upload never overwrites a working local copy.
    """
    bucket, key = parse_s3_uri(uri)
    client = s3_client or boto3.client(
        "s3", region_name=os.getenv("AWS_REGION", "us-east-1")
    )
    body = client.get_object(Bucket=bucket, Key=key)["Body"].read()
    data = json.loads(body)
    if not isinstance(data, list):
        raise ValueError(f"catalog at {uri} is not a JSON array")
    tmp = dest.with_suffix(".json.tmp")
    tmp.write_bytes(body)
    tmp.replace(dest)
    return len(data)


def sync_catalog_at_startup(dest: Path, s3_client=None) -> Optional[int]:
    """Fetch the catalog if SNAPSCAN_CATALOG_S3_URI is set.

    If the download fails, the existing local copy is kept. If there is no
    local copy either, raise: a backend with an empty catalog matches nothing
    and would fail silently on every scan.
    """
    uri = os.getenv(CATALOG_URI_ENV)
    if not uri:
        if not dest.exists():
            log.warning(
                "No product catalog at %s and %s is unset: scans will match nothing. "
                "Run scripts/fetch_catalog.py or set %s.",
                dest,
                CATALOG_URI_ENV,
                CATALOG_URI_ENV,
            )
        return None
    try:
        count = fetch_catalog(uri, dest, s3_client)
    except Exception as e:
        if dest.exists():
            log.warning("Catalog download from %s failed (%s); using local copy", uri, e)
            return None
        raise RuntimeError(f"Catalog download from {uri} failed: {e}") from e
    log.info("Downloaded %d products from %s", count, uri)
    return count
