import io
import json

import pytest

from app.services import catalog


class FakeS3:
    def __init__(self, body: bytes = b"", error: Exception | None = None):
        self.body = body
        self.error = error
        self.calls = []

    def get_object(self, Bucket, Key):
        self.calls.append((Bucket, Key))
        if self.error:
            raise self.error
        return {"Body": io.BytesIO(self.body)}


PRODUCTS = [{"name": "Ring Donut", "CIC Code": "00000001", "label": "Ring Donut"}]


def test_parse_s3_uri():
    assert catalog.parse_s3_uri("s3://bucket/path/products.json") == (
        "bucket",
        "path/products.json",
    )


@pytest.mark.parametrize("uri", ["bucket/key", "s3://bucket", "s3://bucket/", "s3:///key"])
def test_parse_s3_uri_rejects_bad_uris(uri):
    with pytest.raises(ValueError):
        catalog.parse_s3_uri(uri)


def test_fetch_writes_catalog(tmp_path):
    dest = tmp_path / "products.json"
    s3 = FakeS3(json.dumps(PRODUCTS).encode())
    assert catalog.fetch_catalog("s3://b/k.json", dest, s3) == 1
    assert s3.calls == [("b", "k.json")]
    assert json.loads(dest.read_text()) == PRODUCTS


def test_fetch_rejects_non_array_and_keeps_old_copy(tmp_path):
    dest = tmp_path / "products.json"
    dest.write_text("[]")
    with pytest.raises(ValueError):
        catalog.fetch_catalog("s3://b/k", dest, FakeS3(b'{"not": "a list"}'))
    assert dest.read_text() == "[]"


def test_startup_skips_without_env(tmp_path, monkeypatch):
    monkeypatch.delenv(catalog.CATALOG_URI_ENV, raising=False)
    s3 = FakeS3()
    assert catalog.sync_catalog_at_startup(tmp_path / "p.json", s3) is None
    assert s3.calls == []


def test_startup_failure_keeps_local_copy(tmp_path, monkeypatch):
    monkeypatch.setenv(catalog.CATALOG_URI_ENV, "s3://b/k")
    dest = tmp_path / "p.json"
    dest.write_text("[]")
    assert catalog.sync_catalog_at_startup(dest, FakeS3(error=OSError("down"))) is None
    assert dest.read_text() == "[]"


def test_startup_failure_without_local_copy_raises(tmp_path, monkeypatch):
    monkeypatch.setenv(catalog.CATALOG_URI_ENV, "s3://b/k")
    with pytest.raises(RuntimeError):
        catalog.sync_catalog_at_startup(tmp_path / "p.json", FakeS3(error=OSError("down")))
