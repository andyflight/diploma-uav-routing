import sqlite3
import uuid

import pytest


SCHEMA = """
    CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        username TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS tokens (
        token TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        refresh_token TEXT UNIQUE NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (user_id) REFERENCES users(id)
    );
    CREATE TABLE IF NOT EXISTS missions (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        name TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'draft',
        start_base_lat REAL,
        start_base_lon REAL,
        end_base_lat REAL,
        end_base_lon REAL,
        discovery_radius REAL,
        max_distance REAL,
        route_json TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (user_id) REFERENCES users(id)
    );
    CREATE TABLE IF NOT EXISTS mission_objects (
        id TEXT PRIMARY KEY,
        mission_id TEXT NOT NULL,
        number INTEGER NOT NULL,
        latitude REAL NOT NULL,
        longitude REAL NOT NULL,
        FOREIGN KEY (mission_id) REFERENCES missions(id) ON DELETE CASCADE
    );
"""


@pytest.fixture
def db_user(tmp_path, monkeypatch):
    """Temp SQLite DB with schema + one test user. Returns (db_path, user_id)."""
    db_file = tmp_path / "test.db"

    conn = sqlite3.connect(str(db_file))
    conn.executescript(SCHEMA)
    user_id = str(uuid.uuid4())
    conn.execute(
        "INSERT INTO users (id, username, password_hash) VALUES (?, ?, ?)",
        (user_id, "testuser", "dummy_hash"),
    )
    conn.commit()
    conn.close()

    import app.database as db_module
    monkeypatch.setattr(db_module, "DB_PATH", db_file)

    return db_file, user_id
