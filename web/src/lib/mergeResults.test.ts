import assert from "node:assert/strict";
import { describe, test } from "node:test";

import type { InventoryItem, ScanResult } from "../types.ts";
import { mergeResults } from "./mergeResults.ts";

function item(overrides: Partial<InventoryItem>): InventoryItem {
  return {
    name: "Ring Donut",
    cic_code: "00000001",
    count: 1,
    crop_image_urls: [],
    ...overrides,
  };
}

describe("mergeResults", () => {
  test("sums counts and concatenates crops for the same cic_code", () => {
    const merged = mergeResults([
      { items: [item({ count: 2, crop_image_urls: ["a"] })], total_boxes: 2 },
      { items: [item({ count: 1, crop_image_urls: ["b"] })], total_boxes: 1 },
    ]);
    assert.equal(merged.items.length, 1);
    assert.equal(merged.items[0].count, 3);
    assert.deepEqual(merged.items[0].crop_image_urls, ["a", "b"]);
  });

  test("sums total_boxes", () => {
    const merged = mergeResults([
      { items: [], total_boxes: 3 },
      { items: [], total_boxes: 4 },
    ]);
    assert.equal(merged.total_boxes, 7);
  });

  test("keeps unknowns (cic_code '--') separate and after known items", () => {
    const unknownA = item({ name: "Unknown", cic_code: "--", crop_image_urls: ["u1"] });
    const unknownB = item({ name: "Unknown", cic_code: "--", crop_image_urls: ["u2"] });
    const known = item({ cic_code: "11111111" });
    const merged = mergeResults([
      { items: [unknownA, known], total_boxes: 2 },
      { items: [unknownB], total_boxes: 1 },
    ]);
    assert.deepEqual(
      merged.items.map((i) => i.cic_code),
      ["11111111", "--", "--"],
    );
    assert.deepEqual(merged.items[1].crop_image_urls, ["u1"]);
    assert.deepEqual(merged.items[2].crop_image_urls, ["u2"]);
  });

  test("does not mutate its input", () => {
    const input: ScanResult[] = [
      { items: [item({ count: 2, crop_image_urls: ["a"] })], total_boxes: 2 },
      { items: [item({ count: 1, crop_image_urls: ["b"] })], total_boxes: 1 },
    ];
    const before = structuredClone(input);
    mergeResults(input);
    assert.deepEqual(input, before);
  });

  test("empty input gives no items and zero boxes", () => {
    assert.deepEqual(mergeResults([]), { items: [], total_boxes: 0 });
  });
});
