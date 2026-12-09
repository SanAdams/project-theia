import type { ScanResult } from "../types.ts";

// Sorts a batch of settled uploads: results from the photos that scanned, the
// photos that failed (same order, so they can be retried), and the first
// failure's message.
export function splitSettled<T>(
  photos: T[],
  settled: PromiseSettledResult<ScanResult>[],
): { results: ScanResult[]; failed: T[]; error: string | null } {
  const results: ScanResult[] = [];
  const failed: T[] = [];
  let error: string | null = null;
  settled.forEach((s, i) => {
    if (s.status === "fulfilled") {
      results.push(s.value);
      return;
    }
    failed.push(photos[i]);
    error ??= s.reason instanceof Error ? s.reason.message : String(s.reason);
  });
  return { results, failed, error };
}
