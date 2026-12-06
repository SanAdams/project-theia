// Stopgap guard for F2: checks the screens' SOURCE TEXT, not what they render.
// node --test can't load React Native, so this is the only automated check that
// image URIs go through resolveAssetUrl (relative URLs look the same either way,
// so a missed call site would pass a local manual test). Replace with the F3
// component tests (docs/deploy/TASKS.md) once they exist, then delete this file.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, test } from "node:test";

const SRC = import.meta.dirname;
const THIS_FILE = "assetUrlCallSites.test.ts";
const CALL_SITES = ["components/CropGalleryModal.tsx", "screens/ResultsScreen.tsx"];

const read = (rel: string) => readFileSync(path.join(SRC, rel), "utf8");

describe("image call sites use resolveAssetUrl", () => {
  for (const file of CALL_SITES) {
    test(`${file}: every Image uri goes through resolveAssetUrl(`, () => {
      const uris = [...read(file).matchAll(/\buri:\s*(\S+)/g)].map((m) => m[1]);
      assert.ok(uris.length > 0, `no "uri:" found in ${file}; update this test`);
      for (const value of uris) {
        assert.ok(
          value.startsWith("resolveAssetUrl("),
          `${file}: uri is "${value}", expected resolveAssetUrl(...)`,
        );
      }
    });

    test(`${file}: imports resolveAssetUrl from ../services/api`, () => {
      assert.match(
        read(file),
        /import\s*\{[^}]*\bresolveAssetUrl\b[^}]*\}\s*from\s*["']\.\.\/services\/api["']/,
      );
    });
  }

  test("only services/api.ts refers to resolvedApiBaseUrl", () => {
    const offenders = readdirSync(SRC, { recursive: true, encoding: "utf8" })
      .map((rel) => rel.split(path.sep).join("/"))
      .filter((rel) => /\.tsx?$/.test(rel))
      .filter((rel) => rel !== "services/api.ts" && rel !== THIS_FILE)
      .filter((rel) => read(rel).includes("resolvedApiBaseUrl"));
    assert.deepEqual(
      offenders,
      [],
      "build asset URLs with resolveAssetUrl(url), not by prefixing resolvedApiBaseUrl",
    );
  });
});
