import type { ScanResult } from "../types.ts";
import {
  buildAuthHeaders,
  joinAssetUrl,
  missingWebApiUrlWarning,
  resolveWebApiBaseUrl,
} from "./apiConfig.ts";
import { withImageType } from "./uploadFile.ts";

// VITE_API_URL when set (deployed backend), else port 8000 on the host the
// browser loaded the app from (localhost or LAN IP).
// Read env vars literally here: Vite only inlines literal import.meta.env.VITE_* reads.
const BASE_URL = resolveWebApiBaseUrl(
  import.meta.env.VITE_API_URL,
  window.location.hostname,
  "http://localhost:8000",
);

const warning = missingWebApiUrlWarning(
  import.meta.env.VITE_API_URL,
  window.location.protocol,
);
if (warning) console.warn(warning);

// X-API-Key header when VITE_API_KEY is set; empty otherwise.
const AUTH_HEADERS = buildAuthHeaders(import.meta.env.VITE_API_KEY);

// URL to load a backend image (crop or barcode) from: absolute presigned URLs
// pass through untouched, relative /static/... paths get the backend base.
export function resolveAssetUrl(url: string): string {
  return joinAssetUrl(url, BASE_URL);
}

// Uploads one photo. HEIC is sent as-is: the backend converts it.
export async function scanImage(file: File): Promise<ScanResult> {
  const form = new FormData();
  form.append("file", withImageType(file), file.name);
  // No Content-Type header: the browser sets it with the multipart boundary.
  const res = await fetch(`${BASE_URL}/api/v1/scan`, {
    method: "POST",
    headers: AUTH_HEADERS,
    body: form,
  });
  if (!res.ok) {
    throw new Error(`Server error ${res.status}: ${await res.text()}`);
  }
  return res.json() as Promise<ScanResult>;
}
