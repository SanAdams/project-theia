import type { InventoryItem, ScanResult } from "../types.ts";

// Combines the per-photo scan results into one list: items with the same CIC
// code add their counts and crops together; unknowns ("--") stay separate,
// after the known items. The input is not modified.
export function mergeResults(results: ScanResult[]): ScanResult {
  const known = new Map<string, InventoryItem>();
  const unknowns: InventoryItem[] = [];
  let total_boxes = 0;

  for (const result of results) {
    total_boxes += result.total_boxes;
    for (const item of result.items) {
      const copy = { ...item, crop_image_urls: [...item.crop_image_urls] };
      if (item.cic_code === "--") {
        unknowns.push(copy);
        continue;
      }
      const existing = known.get(item.cic_code);
      if (existing) {
        existing.count += item.count;
        existing.crop_image_urls.push(...item.crop_image_urls);
      } else {
        known.set(item.cic_code, copy);
      }
    }
  }

  return { items: [...known.values(), ...unknowns], total_boxes };
}
