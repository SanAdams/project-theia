import assert from "node:assert/strict";
import { describe, test } from "node:test";

import type { ScanResult } from "../types.ts";
import { splitSettled } from "./scanBatch.ts";

const r = (total_boxes: number): ScanResult => ({ items: [], total_boxes });
const ok = (value: ScanResult): PromiseSettledResult<ScanResult> => ({ status: "fulfilled", value });
const bad = (reason: unknown): PromiseSettledResult<ScanResult> => ({ status: "rejected", reason });

describe("splitSettled", () => {
  test("all succeeded: every result, nothing failed, no error", () => {
    assert.deepEqual(splitSettled(["a", "b"], [ok(r(1)), ok(r(2))]), {
      results: [r(1), r(2)],
      failed: [],
      error: null,
    });
  });

  test("partial failure: keeps successes, returns the failed photos in order", () => {
    const out = splitSettled(["a", "b", "c"], [bad(new Error("boom")), ok(r(2)), bad(new Error("bang"))]);
    assert.deepEqual(out.results, [r(2)]);
    assert.deepEqual(out.failed, ["a", "c"]);
  });

  test("error is the first failure's message", () => {
    const out = splitSettled(["a", "b"], [bad(new Error("boom")), bad(new Error("bang"))]);
    assert.equal(out.error, "boom");
  });

  test("non-Error rejection is stringified", () => {
    assert.equal(splitSettled(["a"], [bad("offline")]).error, "offline");
  });
});
