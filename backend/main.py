import logging
import os
from contextlib import asynccontextmanager
from pathlib import Path
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from dotenv import load_dotenv
from app.routers import inventory
from app.services.catalog import sync_catalog_at_startup
from app.services.rekognition import PRODUCTS_PATH

load_dotenv()


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Configure after uvicorn has finished its own logging setup.
    # Attaching directly to the "app" logger (parent of all our loggers)
    # with propagate=False means uvicorn's root-logger config can't interfere.
    handler = logging.StreamHandler()
    handler.setFormatter(logging.Formatter("%(levelname)s %(name)s: %(message)s"))
    log_level = getattr(
        logging, os.getenv("REKOGNITION_LOG_LEVEL", "INFO").upper(), logging.INFO
    )
    app_log = logging.getLogger("app")
    app_log.addHandler(handler)
    app_log.setLevel(log_level)
    app_log.propagate = False
    # products.json is not in git; fetch it from S3 when SNAPSCAN_CATALOG_S3_URI is set.
    sync_catalog_at_startup(PRODUCTS_PATH)
    yield


app = FastAPI(title="Snap and Scan API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health():
    """Load balancer health check. No auth, outside /api/v1."""
    return {"status": "ok"}


app.include_router(inventory.router, prefix="/api/v1")
# Anchored to this file so the app imports from any cwd (the pre-commit hook
# runs pytest from the repo root).
app.mount(
    "/static",
    StaticFiles(directory=Path(__file__).parent / "static"),
    name="static",
)
