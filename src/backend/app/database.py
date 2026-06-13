import sqlite3
import json
import uuid
from pathlib import Path

import bcrypt

DB_PATH = Path(__file__).parent.parent / "uav.db"

# Demo user credentials
DEMO_USERNAME = "demo"
DEMO_PASSWORD = "demo123"


def get_connection() -> sqlite3.Connection:
    conn = sqlite3.connect(str(DB_PATH))
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("PRAGMA foreign_keys=ON")
    return conn


def init_db():
    conn = get_connection()
    conn.executescript("""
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
    """)
    conn.commit()

    _seed_demo_data(conn)
    conn.close()


def _seed_demo_data(conn: sqlite3.Connection):
    """Insert demo user and missions if they don't exist yet."""
    existing = conn.execute("SELECT id FROM users WHERE username = ?", (DEMO_USERNAME,)).fetchone()
    if existing:
        return  # already seeded

    user_id = str(uuid.uuid4())
    pw_hash = bcrypt.hashpw(DEMO_PASSWORD.encode(), bcrypt.gensalt()).decode()
    conn.execute(
        "INSERT INTO users (id, username, password_hash) VALUES (?, ?, ?)",
        (user_id, DEMO_USERNAME, pw_hash),
    )

    # --- Mission 1: calculated with route ---
    m1_id = "mission-1"
    route_json_1 = json.dumps({
        "waypoints": [
            {"id": "wp-0", "order": 0, "coordinates": {"latitude": 50.1400, "longitude": 24.5900}},
            {"id": "wp-1", "order": 1, "coordinates": {"latitude": 50.1580, "longitude": 24.6180}},
            {"id": "wp-2", "order": 2, "coordinates": {"latitude": 50.1820, "longitude": 24.6480}},
            {"id": "wp-3", "order": 3, "coordinates": {"latitude": 50.2020, "longitude": 24.6780}},
            {"id": "wp-4", "order": 4, "coordinates": {"latitude": 50.2120, "longitude": 24.7080}},
            {"id": "wp-5", "order": 5, "coordinates": {"latitude": 50.2400, "longitude": 24.7500}},
        ],
        "stats": {
            "totalDistance": 19450.5,
            "coverage": 80.00,
            "discoveredObjects": ["obj-1", "obj-2", "obj-3", "obj-4"],
            "undiscoveredObjects": ["obj-5"],
        },
    })
    conn.execute(
        """INSERT INTO missions (id, user_id, name, status, start_base_lat, start_base_lon,
           end_base_lat, end_base_lon, discovery_radius, max_distance, route_json,
           created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        (m1_id, user_id, "Розвідка передмістя", "calculated",
         50.1400, 24.5900, 50.2400, 24.7500,
         300.0, 25000.0, route_json_1,
         "2026-05-13T08:00:00Z", "2026-05-13T15:45:00Z"),
    )
    m1_objects = [
        ("obj-1", m1_id, 1, 50.1600, 24.6200),
        ("obj-2", m1_id, 2, 50.1800, 24.6500),
        ("obj-3", m1_id, 3, 50.2000, 24.6800),
        ("obj-4", m1_id, 4, 50.2100, 24.7100),
        ("obj-5", m1_id, 5, 50.1900, 24.7300),
    ]
    conn.executemany(
        "INSERT INTO mission_objects (id, mission_id, number, latitude, longitude) VALUES (?, ?, ?, ?, ?)",
        m1_objects,
    )

    # --- Mission 2: draft with objects ---
    m2_id = "mission-2"
    conn.execute(
        """INSERT INTO missions (id, user_id, name, status, start_base_lat, start_base_lon,
           end_base_lat, end_base_lon, discovery_radius, max_distance, route_json,
           created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        (m2_id, user_id, "Обстеження промзони", "draft",
         50.1500, 24.6000, 50.2300, 24.7400,
         250.0, 20000.0, None,
         "2026-05-14T10:00:00Z", "2026-05-14T10:30:00Z"),
    )
    m2_objects = [
        ("obj-6", m2_id, 1, 50.1700, 24.6300),
        ("obj-7", m2_id, 2, 50.1850, 24.6600),
        ("obj-8", m2_id, 3, 50.2050, 24.6900),
    ]
    conn.executemany(
        "INSERT INTO mission_objects (id, mission_id, number, latitude, longitude) VALUES (?, ?, ?, ?, ?)",
        m2_objects,
    )

    # --- Mission 3: empty draft ---
    m3_id = "mission-3"
    conn.execute(
        """INSERT INTO missions (id, user_id, name, status, start_base_lat, start_base_lon,
           end_base_lat, end_base_lon, discovery_radius, max_distance, route_json,
           created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        (m3_id, user_id, "Тестова місія", "draft",
         None, None, None, None,
         None, None, None,
         "2026-05-14T12:00:00Z", "2026-05-14T12:00:00Z"),
    )

    conn.commit()

