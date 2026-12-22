import io

import httpx
import pytest

from app.core.config import settings
from app.storage.base import StorageObjectExistsError, StorageUnavailableError
from app.storage.s3 import S3StorageService


@pytest.mark.parametrize("status,body,error", [
    (200, {}, None),
    (400, {"statusCode": "409", "error": "Duplicate"}, StorageObjectExistsError),
    (409, {"code": "KeyAlreadyExists"}, StorageObjectExistsError),
    (403, {}, StorageUnavailableError),
    (503, None, StorageUnavailableError),
])
def test_create_supabase_object(monkeypatch, status, body, error):
    monkeypatch.setattr(settings, "S3_ENDPOINT_URL", "https://storage.example/storage/v1/s3/")
    monkeypatch.setattr(settings, "SUPABASE_SECRET_KEY", "unit-test-only")
    store = S3StorageService(client=object(), bucket="private")

    def post(url, *, content, headers, timeout, follow_redirects):
        assert url == "https://storage.example/storage/v1/object/private/orgs/a%20b"
        assert headers["x-upsert"] == "false"
        assert headers["apikey"] == "unit-test-only"
        assert timeout == 30 and not follow_redirects
        assert content.read() == b"sample"
        return httpx.Response(status, json=body)

    monkeypatch.setattr(httpx, "post", post)
    args = ("orgs/a b", io.BytesIO(b"sample"), "text/plain")
    if error:
        with pytest.raises(error):
            store.save_new(*args)
    else:
        assert store.save_new(*args) == args[0]
