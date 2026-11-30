"""Test connection setup failure cleanup. Edit when DB connection setup changes."""
import pytest

from backend.db import connection


@pytest.mark.asyncio
async def test_request_connection_is_closed_when_pragma_fails(monkeypatch, tmp_path):
    class BrokenConnection:
        row_factory = None
        closed = False

        async def execute(self, _query):
            raise RuntimeError("pragma failed")

        async def close(self):
            self.closed = True

    db = BrokenConnection()

    async def connect(_path):
        return db

    monkeypatch.setattr(connection.aiosqlite, "connect", connect)
    with pytest.raises(RuntimeError, match="pragma failed"):
        await connection.open_request_db(tmp_path / "test.sqlite3")
    assert db.closed
