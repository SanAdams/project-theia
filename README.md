# Snap and Scan

Inventory scanning powered by computer vision. Open the web app on your phone, point it at a freezer full of boxes and get an instant tally by product.

## How it works

1. User photographs boxes in the freezer using the web app
2. Image is sent to the Python backend
3. AWS Rekognition reads text labels on each box
4. Labels are fuzzy-matched against a known product list to normalize OCR variations
5. Results are tallied by product and displayed in-app

## Structure

```
snap-and-scan/
├── web/            # React + Vite web app
├── backend/        # Python FastAPI backend
└── infrastructure/ # AWS setup notes
```

## Prerequisites

- AWS account with Rekognition access
- Python 3.11+
- Node.js 22.18+

## Backend setup

```bash
cd backend
python -m venv venv
source venv/bin/activate   # macOS/Linux
# venv\Scripts\activate    # Windows
pip install -r requirements.txt
cp .env.example .env       # fill in your AWS credentials
uvicorn main:app --reload
```

## Web setup

```bash
cd web
npm install
npm run dev
```

Open the printed `Local:` URL. To use it from a phone on the same network, run `npm run dev -- --host` and open the `Network:` URL; the app calls the backend on port 8000 of the same host.

## Product normalization

The backend fuzzy-matches detected labels against a known product list (`backend/products.json`) to handle OCR typos and casing variations. The catalog is not in this repo. Create your own `backend/products.json` (an array of `{"name", "CIC Code", "label"}` objects), or set `SNAPSCAN_CATALOG_S3_URI=s3://bucket/key` in `backend/.env` and run `python scripts/fetch_catalog.py`. When that variable is set, the backend also downloads the catalog on startup.

## AWS setup

See [infrastructure/README.md](infrastructure/README.md) for the required IAM policy.
