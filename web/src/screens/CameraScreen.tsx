import { useEffect, useRef, useState } from "react";
import type { InventoryItem, ScanResult } from "../types.ts";
import { scanImage } from "../lib/api.ts";
import { mergeResults } from "../lib/mergeResults.ts";
import { splitSettled } from "../lib/scanBatch.ts";

type Props = { onResults(items: InventoryItem[], total: number): void };

// previewUrl is null for HEIC: most browsers can't display it, so the queue
// shows a labelled tile instead of a broken image.
type QueuedPhoto = { file: File; previewUrl: string | null };

function isHeic(file: File): boolean {
  return /heic|heif/i.test(file.type) || /\.(heic|heif)$/i.test(file.name);
}

function revoke(photos: QueuedPhoto[]) {
  for (const p of photos) if (p.previewUrl) URL.revokeObjectURL(p.previewUrl);
}

export default function CameraScreen({ onResults }: Props) {
  const [queue, setQueue] = useState<QueuedPhoto[]>([]);
  // Results from photos that already scanned in a batch where others failed:
  // only the failed photos are retried, and these are merged in at the end.
  const [scanned, setScanned] = useState<ScanResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  const libraryInput = useRef<HTMLInputElement>(null);

  // Revoke whatever is still queued if the screen goes away (e.g. browser Forward).
  const queueRef = useRef(queue);
  queueRef.current = queue;
  useEffect(() => () => revoke(queueRef.current), []);

  const addFiles = (input: HTMLInputElement) => {
    const added = Array.from(input.files ?? []).map((file) => ({
      file,
      previewUrl: isHeic(file) ? null : URL.createObjectURL(file),
    }));
    input.value = ""; // so picking the same file again still fires onChange
    setError(null);
    setQueue((q) => [...q, ...added]);
  };

  const removePhoto = (index: number) => {
    revoke([queue[index]]);
    setError(null);
    setQueue((q) => q.filter((_, i) => i !== index));
  };

  const handleScan = async () => {
    setLoading(true);
    setError(null);
    const settled = await Promise.allSettled(queue.map((q) => scanImage(q.file)));
    const { results, failed, error } = splitSettled(queue, settled);
    const allScanned = [...scanned, ...results];
    revoke(queue.filter((q) => !failed.includes(q)));
    setLoading(false);
    if (failed.length === 0) {
      const { items, total_boxes } = mergeResults(allScanned);
      setQueue([]);
      setScanned([]);
      onResults(items, total_boxes);
      return;
    }
    setQueue(failed);
    setScanned(allScanned);
    setError(
      `Failed to process ${failed.length} of ${queue.length} photos: ${error}. ` +
        "Scan again to retry them.",
    );
  };

  return (
    <div className="camera">
      <h2 className="camera-title">Scan Freezer Inventory</h2>
      <p className="camera-subtitle">
        Add photos of the boxes in the freezer, then tap Scan
      </p>

      {queue.length > 0 && (
        <div className="queue">
          {queue.map((q, i) => (
            <div key={q.previewUrl ?? `${q.file.name}-${i}`} className="thumb">
              {q.previewUrl ? (
                <img src={q.previewUrl} alt={q.file.name} />
              ) : (
                <div className="thumb-placeholder">
                  <strong>HEIC</strong>
                  <span>{q.file.name}</span>
                </div>
              )}
              <button
                className="thumb-remove"
                onClick={() => removePhoto(i)}
                aria-label={`Remove ${q.file.name}`}
                disabled={loading}
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}

      {error && <p className="error">{error}</p>}

      <input
        ref={cameraInput}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        onChange={(e) => addFiles(e.currentTarget)}
      />
      <input
        ref={libraryInput}
        type="file"
        accept="image/*,.heic,.heif"
        multiple
        hidden
        onChange={(e) => addFiles(e.currentTarget)}
      />

      {loading ? (
        <div className="spinner" role="status" aria-label="Scanning" />
      ) : (
        <>
          <button className="btn btn-primary" onClick={() => cameraInput.current?.click()}>
            Take Photo
          </button>
          <button className="btn btn-text" onClick={() => libraryInput.current?.click()}>
            Choose from Library
          </button>
          {queue.length > 0 ? (
            <button className="btn btn-scan" onClick={handleScan}>
              Scan {queue.length} Photo{queue.length !== 1 ? "s" : ""}
            </button>
          ) : (
            scanned.length > 0 && (
              <button className="btn btn-scan" onClick={handleScan}>
                Show Results
              </button>
            )
          )}
        </>
      )}
    </div>
  );
}
