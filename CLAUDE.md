# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

Snap and Scan (SNS for short; formerly Project Theia) is an inventory scanning app that uses computer vision to count products in commercial freezers. Users photograph boxes, AWS Rekognition performs OCR on box labels, and fuzzy matching identifies products with counts.

## Last Session

**Date:** 2026-12-09  
**Note:** Replaced the Expo app (`mobile/`) with a web-only Vite + React app in `web/` (PR #12; the old app is at tag `expo-app-last`). Moved Amplify hosting to a new `snap-and-scan` app in us-west-2 and deleted the old us-east-1/us-east-2 apps, their webhooks and the `projecttheia.dev` hosted zone. Still open: the manual checks from PR #12 (real iPhone `.heic`, phone camera, Ctrl+Shift+B), and `pytest` is missing from the local backend venv (`pip install -r requirements.txt`).

Earlier (2026-12-07): renamed the project from Project Theia to Snap and Scan. Machine names (AWS resources, env vars, worktree folders) use the `snapscan` prefix, which avoids confusion with Amazon SNS. The GitHub repo is `SanAdams/snap-and-scan`, and the worktree-hook escape hatch is now `SNAPSCAN_ALLOW_MAIN_EDIT`.

## Setup Commands

```bash
# Backend (run from backend/)
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env  # Add AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_REGION
uvicorn main:app --reload --host 0.0.0.0

# Web (run from web/)
npm install
npm run dev        # add -- --host to reach it from a phone on the LAN
npm test           # Node's built-in test runner
```

The VS Code task **Ctrl+Shift+B** (Start Snap and Scan, in the committed `.vscode/tasks.json`) stops any running services, then starts the backend and the web app. `backend/scripts/stop.ps1` handles the teardown.

## Test data

`pytest` (run from `backend/`) must pass on a fresh clone with no extra files. Unit tests build their own images in memory; do not make a test depend on a photo.

Without `backend/products.json`, `test_eval_regression.py` skips (an empty catalog would pass trivially); fetch it with `scripts/fetch_catalog.py`.

The real-photo eval photos (`backend/eval/images/`) and the photo library (`backend/tests/test_images/`) are gitignored because the repo is public. Without the eval photos, `test_eval_regression.py` still runs its text-only cases, warns about the skipped photos, and skips the recall comparison. To run the full gate, copy `backend/eval/images/` in from a checkout that has it (a fetch script from S3 is planned: card A7 in `docs/deploy/TASKS.md`). `backend/tests/test_images/` is for manual experiments only.

## Parallel sessions: one worktree per task

Several Claude sessions may be open on this repo at once. They share the same files and git state, so never edit in the main checkout.

1. At the start of a task that edits files, run `git worktree list` and `git branch --show-current`. If you are in the main checkout, do not edit there.
2. Create your own worktree off the latest master in a sibling folder: `git fetch && git worktree add -b deploy/<card-id>-<slug> ../snapscan-<card-id> origin/master`. Work only inside it.
3. Before starting a card, check nobody has it: `git branch -a` and `gh pr list`. If a branch or PR for the card exists, stop and tell the user.
4. Never run `git checkout` or `git switch` in a folder you did not create, and never edit or revert uncommitted changes you did not make.
5. Gitignored files (`.env`, eval photos) do not exist in a new worktree; see "Test data".
6. When your PR is merged, remove your worktree: `git worktree remove ../snapscan-<card-id>`.

## Architecture

### Recognition Pipeline (`backend/app/services/rekognition.py`)

Two-pass approach:

1. **DetectLabels** — finds box-like regions in the image (Box, Cardboard, Carton, etc.), deduplicates overlapping bounding boxes via IoU
2. **DetectText per crop** — each region is cropped from the image (with 2% padding) and sent to Rekognition separately, so small labels fill more of the frame
3. **Fallback** — if DetectLabels finds no regions, falls back to full-image DetectText with spatial grouping (`X_PAD`/`Y_PAD` tolerances)

Matching is done by `_match_product`:

- **Primary**: fuzzy match (rapidfuzz, 80% cutoff) against `product.label`

`_products` is cached in memory but re-read automatically when `products.json`'s mtime changes — no restart needed after catalog edits.

The catalog is **not in git** (the repo is public; `backend/products.json` is gitignored and was purged from history). With `SNAPSCAN_CATALOG_S3_URI=s3://bucket/key` set, `main.py` downloads it on startup (`app/services/catalog.py`), and `python scripts/fetch_catalog.py` fetches it for local dev. Never commit it, and never commit the order-guide PDFs it is parsed from.

### Product Catalog (`backend/products.json`)

Array of objects:

```json
{
  "name": "Ring Donut",
  "CIC Code": "94981327",
  "label": "READY TO FINISH RING YEAST-RAISED DONUT"
}
```

- `name` — canonical product name (Pascal case)
- `CIC Code` — 8-digit identifier used in inventory systems
- `label` — exact text printed on the box label; used for OCR matching instead of `name` when set

Parser: `backend/scripts/parse_products.py` regenerates from `Order Inventory Guides Jan 2026.pdf` using pdfplumber.

### API (`backend/app/routers/inventory.py`)

`POST /api/v1/scan` — accepts `multipart/form-data` with a `file` field, returns:

```json
{
  "items": [{ "name": "...", "cic_code": "...", "count": 1 }],
  "total_boxes": 1
}
```

Images are compressed to under 5 MB before being sent to Rekognition (`image_processor.py`).

### Web (`web/`)

Vite + React + TypeScript, plain CSS, no router. Key files:

- `src/App.tsx` — header and screen switch. Navigation uses the browser history API: scan results are stored in `history.state`, so back/forward and refresh work.
- `src/screens/CameraScreen.tsx` — file inputs (camera / library), photo queue, triggers scan
- `src/screens/ResultsScreen.tsx` — paginated results table; `src/components/CropGallery.tsx` — crop photos in a `<dialog>`
- `src/lib/api.ts` — scan upload via `fetch`; `resolveAssetUrl` builds every backend image URL
- `src/lib/*.ts` — pure logic (`apiConfig`, `mergeResults`, `uploadFile`, `history`), tested with `npm test`

Optional `web/.env` (Vite bakes `VITE_*` in at build time):

```
VITE_API_URL=https://<backend>   # unset → http://<page hostname>:8000
VITE_API_KEY=<key>               # sent as X-API-Key when set
```

HEIC photos are uploaded unchanged and converted by the backend; `withImageType` labels the untyped `.heic` files Windows browsers produce.

Native mobile is paused; the last Expo app is at git tag `expo-app-last`.

Hosting: the Amplify app `snap-and-scan` in **us-west-2** builds `master` on every push (`amplify.yml`, app root `web/`, Node 22). If a merge doesn't trigger a build, check that the app's connected repository is `SanAdams/snap-and-scan`: after the GitHub repo rename, older apps kept the old URL and silently ignored pushes.

## Debugging

When debugging upload or connectivity failures, **validate `.env` first**: ping or curl every configured host and IP before looking at any code. A stale IP is a common silent failure mode.

Backend logs are verbose by design: every DetectText detection, spatial group, top-5 fuzzy match scores, and final result are logged to INFO. Watch the Backend terminal during scans to diagnose matching issues.

## Debugging protocol for layout/visibility bugs

Do NOT propose a fix until you have measurements. In order:

1. Prove the running bundle is the edited file: add a visible version
   tag to on-screen text + a module-level console.log. If it doesn't
   appear, stop — fix the build/import, not the layout.
2. Log the inputs (dimensions, item counts, computed values) and add
   `getBoundingClientRect` / `ResizeObserver` probes to each structural element. Compare INTENDED size
   vs RESOLVED size — the first mismatch names the culprit.
3. Check the DOM: clientHeight vs scrollHeight and computed
   overflow on html/body/#root.
4. Only then propose a fix, and state which measurement it explains.

If two consecutive fixes produce zero visual change, assume the wrong
code is being served (cache, duplicate file, stale export) until proven
otherwise.

## Architecture Reference

Detailed pipeline documentation (box cropping, nickname matching, results display — inputs, outputs, key files per stage) lives in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Read it before explaining pipeline stages. Regenerate it after structural changes.
