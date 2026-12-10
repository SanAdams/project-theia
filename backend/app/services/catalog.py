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
from botocore.config import Config
from botocore.exceptions import ConnectionError as BotoConnectionError
from botocore.exceptions import ConnectTimeoutError, ReadTimeoutError

log = logging.getLogger(__name__)

CATALOG_URI_ENV = "SNAPSCAN_CATALOG_S3_URI"

# Fail fast: a slow S3 must not hold startup past the load balancer's health checks.
_S3_CONFIG = Config(connect_timeout=5, read_timeout=10, retries={"max_attempts": 2})

# Only network trouble falls back to the local copy. A bad URI, missing key,
# denied access or invalid catalog is a configuration error and stops startup.
TRANSIENT_ERRORS = (BotoConnectionError, ConnectTimeoutError, ReadTimeoutError)


def parse_s3_uri(uri: str) -> Tuple[str, str]:
    """Split s3://bucket/key into (bucket, key)."""
    if not uri.startswith("s3://"):
        raise ValueError(f"{CATALOG_URI_ENV} must start with s3://, got {uri!r}")
    bucket, _, key = uri[len("s3://") :].partition("/")
    if not bucket or not key:
        raise ValueError(f"{CATALOG_URI_ENV} must be s3://bucket/key, got {uri!r}")
    return bucket, key


def validate_catalog(data) -> None:
    """Raise ValueError unless data is a non-empty list of products with a name."""
    if not isinstance(data, list) or not data:
        raise ValueError("catalog must be a non-empty JSON array")
    for i, p in enumerate(data):
        if not isinstance(p, dict) or not isinstance(p.get("name"), str) or not p["name"]:
            raise ValueError(f"catalog entry {i} has no string 'name': {p!r}")


def fetch_catalog(uri: str, dest: Path, s3_client=None) -> int:
    """Download the catalog at uri to dest and return its product count.

    The body is validated before dest is replaced, so a bad upload never
    overwrites a working local copy.
    """
    bucket, key = parse_s3_uri(uri)
    client = s3_client or boto3.client(
        "s3", region_name=os.getenv("AWS_REGION", "us-east-1"), config=_S3_CONFIG
    )
    body = client.get_object(Bucket=bucket, Key=key)["Body"].read()
    data = json.loads(body.decode("utf-8"))
    validate_catalog(data)
    tmp = dest.with_suffix(".json.tmp")
    tmp.write_bytes(body)
    tmp.replace(dest)
    return len(data)


def sync_catalog_at_startup(dest: Path, s3_client=None) -> Optional[int]:
    """Fetch the catalog if SNAPSCAN_CATALOG_S3_URI is set.

    On a network error the existing local copy is kept. Anything else, and a
    network error with no local copy, raises: a backend with a wrong or empty
    catalog would fail silently on every scan.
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
    except TRANSIENT_ERRORS as e:
        if dest.exists():
            log.warning("Catalog download from %s failed (%s); using local copy", uri, e)
            return None
        raise RuntimeError(f"Catalog download from {uri} failed: {e}") from e
    log.info("Downloaded %d products from %s", count, uri)
    return count
