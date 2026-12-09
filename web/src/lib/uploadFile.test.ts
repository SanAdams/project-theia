import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { withImageType } from "./uploadFile.ts";

describe("withImageType", () => {
  test("untyped .heic gets image/heic", () => {
    const out = withImageType(new File(["x"], "IMG_1.heic", { type: "" }));
    assert.equal(out.type, "image/heic");
    assert.equal(out.name, "IMG_1.heic");
  });

  test("untyped .HEIF (upper case) gets image/heif", () => {
    const out = withImageType(new File(["x"], "IMG_2.HEIF", { type: "" }));
    assert.equal(out.type, "image/heif");
  });

  test("already-typed file is returned as the same object", () => {
    const f = new File(["x"], "photo.jpg", { type: "image/jpeg" });
    assert.equal(withImageType(f), f);
  });

  test("untyped non-HEIC file is returned unchanged", () => {
    const f = new File(["x"], "notes.txt", { type: "" });
    assert.equal(withImageType(f), f);
  });
});
