// Run with `npm test` (Node's built-in test runner; Node strips the TS types).
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  buildAuthHeaders,
  joinAssetUrl,
  missingWebApiUrlWarning,
  resolveWebApiBaseUrl,
} from "./apiConfig.ts";

const FALLBACK = "http://localhost:8000";

describe("resolveWebApiBaseUrl", () => {
  test("env unset: uses the page hostname on port 8000", () => {
    assert.equal(
      resolveWebApiBaseUrl(undefined, "localhost", FALLBACK),
      "http://localhost:8000",
    );
  });

  test("env unset: works with a LAN IP hostname", () => {
    assert.equal(
      resolveWebApiBaseUrl(undefined, "192.168.1.5", FALLBACK),
      "http://192.168.1.5:8000",
    );
  });

  test("env unset and no hostname: uses the fallback", () => {
    assert.equal(resolveWebApiBaseUrl(undefined, undefined, FALLBACK), FALLBACK);
  });

  test("env set: used as-is", () => {
    assert.equal(
      resolveWebApiBaseUrl("https://abc.us-west-2.on.aws", "localhost", FALLBACK),
      "https://abc.us-west-2.on.aws",
    );
  });

  test("strips a trailing slash", () => {
    assert.equal(
      resolveWebApiBaseUrl("https://x.com/", "localhost", FALLBACK),
      "https://x.com",
    );
  });

  test("strips multiple trailing slashes", () => {
    assert.equal(
      resolveWebApiBaseUrl("https://x.com///", "localhost", FALLBACK),
      "https://x.com",
    );
  });

  test("keeps a path prefix", () => {
    assert.equal(
      resolveWebApiBaseUrl("https://x.com/backend/", "localhost", FALLBACK),
      "https://x.com/backend",
    );
  });

  test("empty env falls back to the hostname", () => {
    assert.equal(
      resolveWebApiBaseUrl("", "localhost", FALLBACK),
      "http://localhost:8000",
    );
  });

  test("whitespace-only env falls back to the hostname", () => {
    assert.equal(
      resolveWebApiBaseUrl("   ", "localhost", FALLBACK),
      "http://localhost:8000",
    );
  });

  test("trims surrounding whitespace before stripping slashes", () => {
    assert.equal(
      resolveWebApiBaseUrl("  https://x.com/ \n", "localhost", FALLBACK),
      "https://x.com",
    );
  });

  test("env is used when there is no hostname", () => {
    assert.equal(
      resolveWebApiBaseUrl("https://api.example.com", undefined, FALLBACK),
      "https://api.example.com",
    );
  });

  test("accepts http:// and an uppercase scheme", () => {
    assert.equal(
      resolveWebApiBaseUrl("http://10.0.0.2:8000", "localhost", FALLBACK),
      "http://10.0.0.2:8000",
    );
    assert.equal(
      resolveWebApiBaseUrl("HTTPS://X.COM/", "localhost", FALLBACK),
      "HTTPS://X.COM",
    );
  });

  test("throws when the env URL has no http(s) scheme", () => {
    for (const bad of ["abc.us-west-2.on.aws", "//x.com", "ftp://x.com"]) {
      assert.throws(
        () => resolveWebApiBaseUrl(bad, "localhost", FALLBACK),
        /EXPO_PUBLIC_WEB_API_URL must start with http:\/\/ or https:\/\//,
        bad,
      );
    }
  });
});

describe("missingWebApiUrlWarning", () => {
  test("https page without env URL: warns", () => {
    const msg = missingWebApiUrlWarning(undefined, "https:");
    assert.ok(msg);
    assert.match(msg, /EXPO_PUBLIC_WEB_API_URL/);
  });

  test("https page with blank env URL: warns", () => {
    assert.ok(missingWebApiUrlWarning("  ", "https:"));
  });

  test("https page with env URL set: no warning", () => {
    assert.equal(missingWebApiUrlWarning("https://x.com", "https:"), null);
  });

  test("http page (local dev) without env URL: no warning", () => {
    assert.equal(missingWebApiUrlWarning(undefined, "http:"), null);
  });

  test("no protocol (native): no warning", () => {
    assert.equal(missingWebApiUrlWarning(undefined, undefined), null);
  });
});

describe("buildAuthHeaders", () => {
  test("undefined key: no headers", () => {
    assert.deepEqual(buildAuthHeaders(undefined), {});
  });

  test("empty or whitespace key: no headers", () => {
    assert.deepEqual(buildAuthHeaders(""), {});
    assert.deepEqual(buildAuthHeaders("   "), {});
  });

  test("key set: sends X-API-Key", () => {
    assert.deepEqual(buildAuthHeaders("abc123"), { "X-API-Key": "abc123" });
  });

  test("key is trimmed", () => {
    assert.deepEqual(buildAuthHeaders(" abc123\n"), { "X-API-Key": "abc123" });
  });
});

describe("joinAssetUrl", () => {
  const LOCAL = "http://localhost:8000";
  // Shape of a real boto3 presigned GET (virtual-hosted, SigV4). Percent-encoded
  // credential and & separators must survive untouched or the signature breaks.
  const PRESIGNED =
    "https://snapscan-images.s3.us-west-2.amazonaws.com/crops/crop_20261127_101500_000001_00_94981327.jpg" +
    "?X-Amz-Algorithm=AWS4-HMAC-SHA256" +
    "&X-Amz-Credential=ASIAEXAMPLE%2F20261127%2Fus-west-2%2Fs3%2Faws4_request" +
    "&X-Amz-Date=20261127T101500Z&X-Amz-Expires=3600" +
    "&X-Amz-Security-Token=IQoJb3JpZ2luX2VjEXAMPLE%2B%2F%3D" +
    "&X-Amz-SignedHeaders=host" +
    "&X-Amz-Signature=0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

  describe("absolute URLs pass through unchanged", () => {
    test("presigned S3 URL is returned byte-for-byte", () => {
      assert.equal(joinAssetUrl(PRESIGNED, LOCAL), PRESIGNED);
    });

    test("http:// URL (e.g. MinIO or localstack)", () => {
      const url = "http://localhost:9000/snapscan/barcodes/94981327.png";
      assert.equal(joinAssetUrl(url, LOCAL), url);
    });

    test("scheme is case-insensitive", () => {
      for (const url of ["HTTPS://X.COM/a.png", "Https://x.com/a.png", "HTTP://x.com/a.png"]) {
        assert.equal(joinAssetUrl(url, LOCAL), url, url);
      }
    });

    test("base is ignored, whatever it is", () => {
      for (const base of ["", "https://x.com/backend", "http://192.168.1.5:8000/"]) {
        assert.equal(joinAssetUrl(PRESIGNED, base), PRESIGNED, base);
      }
    });
  });

  describe("relative URLs get the base prefixed", () => {
    test("local crop URL (today's web behavior)", () => {
      assert.equal(
        joinAssetUrl("/static/crops/crop_20261127_101500_000001_00_94981327.jpg", LOCAL),
        "http://localhost:8000/static/crops/crop_20261127_101500_000001_00_94981327.jpg",
      );
    });

    test("local barcode URL with a LAN base", () => {
      assert.equal(
        joinAssetUrl("/static/barcodes/94981327.png", "http://192.168.1.5:8000"),
        "http://192.168.1.5:8000/static/barcodes/94981327.png",
      );
    });

    test("deployed HTTPS base without a bucket", () => {
      assert.equal(
        joinAssetUrl("/static/barcodes/94981327.png", "https://abc.us-west-2.on.aws"),
        "https://abc.us-west-2.on.aws/static/barcodes/94981327.png",
      );
    });

    test("base path prefix is kept", () => {
      assert.equal(
        joinAssetUrl("/static/a.jpg", "https://x.com/backend"),
        "https://x.com/backend/static/a.jpg",
      );
    });

    test("trailing slashes on the base give a single slash", () => {
      // Native uses EXPO_PUBLIC_API_URL raw, so a trailing slash is possible there.
      for (const base of ["http://10.0.0.2:8000/", "http://10.0.0.2:8000///"]) {
        assert.equal(
          joinAssetUrl("/static/a.jpg", base),
          "http://10.0.0.2:8000/static/a.jpg",
          base,
        );
      }
    });

    test("missing leading slash on the URL is added", () => {
      assert.equal(joinAssetUrl("static/a.jpg", LOCAL), "http://localhost:8000/static/a.jpg");
    });

    test("paths that merely contain 'http' stay relative", () => {
      for (const path of ["/static/http-cache/a.png", "/static/crops/https_a.jpg"]) {
        assert.equal(joinAssetUrl(path, LOCAL), `${LOCAL}${path}`, path);
      }
    });

    test("a scheme without // is not treated as absolute", () => {
      assert.equal(joinAssetUrl("https:foo", LOCAL), "http://localhost:8000/https:foo");
    });
  });
});
