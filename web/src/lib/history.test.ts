import assert from "node:assert/strict";
import { describe, test } from "node:test";

import type { InventoryItem } from "../types.ts";
import { readResults, resultsState } from "./history.ts";

const items: InventoryItem[] = [
  { name: "Ring Donut", cic_code: "00000001", count: 2, crop_image_urls: ["a"] },
];

describe("history helpers", () => {
  test("round-trips results", () => {
    assert.deepEqual(readResults(resultsState(items, 5)), { items, total: 5 });
  });

  test("null state → null", () => {
    assert.equal(readResults(null), null);
  });

  test("state from another screen → null", () => {
    assert.equal(readResults({ screen: "camera" }), null);
  });

  test("entry without the current version → null (saved by an older deploy)", () => {
    assert.equal(readResults({ screen: "results", items, total: 5 }), null);
    assert.equal(readResults({ ...resultsState(items, 5), v: 0 }), null);
  });

  test("malformed results → null", () => {
    assert.equal(readResults({ screen: "results", items: "nope", total: 1 }), null);
    assert.equal(readResults({ screen: "results", items }), null);
  });
});
