import pytest
from fastapi.testclient import TestClient

from backend.main import app


@pytest.fixture
def db_path(tmp_path, monkeypatch):
    path = tmp_path / "test.db"
    monkeypatch.setenv("UNDERCOVER_DB", str(path))
    return path


@pytest.fixture
def client(db_path):
    return TestClient(app)
