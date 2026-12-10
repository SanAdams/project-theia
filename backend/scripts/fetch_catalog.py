"""Download the product catalog from S3 into backend/products.json.

Usage (from backend/, with AWS credentials in .env):
    python scripts/fetch_catalog.py [s3://bucket/key]

The URI defaults to SNAPSCAN_CATALOG_S3_URI from the environment or .env.
"""

import os
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

from dotenv import load_dotenv  # noqa: E402

load_dotenv(BACKEND_DIR / ".env")

from app.services.catalog import CATALOG_URI_ENV, fetch_catalog  # noqa: E402
from app.services.rekognition import PRODUCTS_PATH  # noqa: E402


def main() -> None:
    uri = sys.argv[1] if len(sys.argv) > 1 else os.getenv(CATALOG_URI_ENV)
    if not uri:
        sys.exit(f"Pass an s3:// URI or set {CATALOG_URI_ENV} in backend/.env")
    count = fetch_catalog(uri, PRODUCTS_PATH)
    print(f"Wrote {count} products to {PRODUCTS_PATH}")


if __name__ == "__main__":
    main()
