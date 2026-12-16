from app.config import Settings, load_settings
from pytest import MonkeyPatch


def test_load_settings_uses_defaults(monkeypatch: MonkeyPatch) -> None:
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.delenv("WORKER_INTERNAL_URL", raising=False)

    settings = Settings()

    assert settings.database_url == ""
    assert settings.worker_internal_url == "http://localhost:8000"


def test_load_settings_reads_env(monkeypatch: MonkeyPatch) -> None:
    monkeypatch.setenv("DATABASE_URL", "postgres://example")

    settings = load_settings()

    assert settings.database_url == "postgres://example"
