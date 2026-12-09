import { useRef, useState } from "react";
import type { InventoryItem } from "../types.ts";
import { scanImage } from "../lib/api.ts";
import { mergeResults } from "../lib/mergeResults.ts";

type Props = { onResults(items: InventoryItem[], total: number): void };

// previewUrl is null for HEIC: most browsers can't display it, so the queue
// shows a labelled tile instead of a broken image.
type QueuedPhoto = { file: File; previewUrl: string | null };

function isHeic(file: File): boolean {
  return /heic|heif/i.test(file.type) || /\.(heic|heif)$/i.test(file.name);
}

export default function CameraScreen({ onResults }: Props) {
  const [queue, setQueue] = useState<QueuedPhoto[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  const libraryInput = useRef<HTMLInputElement>(null);

  const addFiles = (input: HTMLInputElement) => {
    const files = Array.from(input.files ?? []);
    input.value = ""; // so picking the same file again still fires onChange
    setQueue((q) => [
      ...q,
      ...files.map((file) => ({
        file,
        previewUrl: isHeic(file) ? null : URL.createObjectURL(file),
      })),
    ]);
  };

  const removePhoto = (index: number) => {
    const url = queue[index].previewUrl;
    if (url) URL.revokeObjectURL(url);
    setQueue((q) => q.filter((_, i) => i !== index));
  };

  const handleScan = async () => {
    setLoading(true);
    setError(null);
    try {
      const results = await Promise.all(queue.map((q) => scanImage(q.file)));
      const { items, total_boxes } = mergeResults(results);
      for (const q of queue) if (q.previewUrl) URL.revokeObjectURL(q.previewUrl);
      setQueue([]);
      onResults(items, total_boxes);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      setError(`Failed to process images: ${message}`);
    } finally {
      setLoading(false);
    }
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
          {queue.length > 0 && (
            <button className="btn btn-scan" onClick={handleScan}>
              Scan {queue.length} Photo{queue.length !== 1 ? "s" : ""}
            </button>
          )}
        </>
      )}
    </div>
  );
}
