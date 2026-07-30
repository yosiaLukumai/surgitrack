import sqlite3
import os

DB_PATH = os.path.join(os.path.dirname(__file__), "surgitrack.db")


def get_conn() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("PRAGMA foreign_keys=ON")
    return conn


def init_db():
    with get_conn() as conn:
        conn.executescript("""
            CREATE TABLE IF NOT EXISTS equipment (
                id          INTEGER PRIMARY KEY AUTOINCREMENT,
                tag_uuid    TEXT    NOT NULL UNIQUE,
                name        TEXT    NOT NULL,
                category    TEXT    NOT NULL DEFAULT '',
                qty         INTEGER NOT NULL DEFAULT 0,
                available   INTEGER NOT NULL DEFAULT 0,
                location    TEXT    NOT NULL DEFAULT '',
                status      TEXT    NOT NULL DEFAULT 'available',
                created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
                updated_at  TEXT    NOT NULL DEFAULT (datetime('now'))
            );

            CREATE TABLE IF NOT EXISTS devices (
                id          INTEGER PRIMARY KEY AUTOINCREMENT,
                device_id   TEXT    NOT NULL UNIQUE,
                alias       TEXT    NOT NULL DEFAULT '',
                port        TEXT    NOT NULL,
                location    TEXT    NOT NULL DEFAULT '',
                firmware    TEXT    NOT NULL DEFAULT '',
                baud        INTEGER NOT NULL DEFAULT 9600,
                status      TEXT    NOT NULL DEFAULT 'offline',
                last_seen   TEXT,
                created_at  TEXT    NOT NULL DEFAULT (datetime('now'))
            );

            CREATE TABLE IF NOT EXISTS operations (
                id          INTEGER PRIMARY KEY AUTOINCREMENT,
                name        TEXT    NOT NULL,
                surgeon     TEXT    NOT NULL DEFAULT '',
                room        TEXT    NOT NULL DEFAULT '',
                status      TEXT    NOT NULL DEFAULT 'preparing',
                notes       TEXT    NOT NULL DEFAULT '',
                started_at  TEXT,
                ended_at    TEXT,
                created_at  TEXT    NOT NULL DEFAULT (datetime('now'))
            );

            CREATE TABLE IF NOT EXISTS scan_events (
                id            INTEGER PRIMARY KEY AUTOINCREMENT,
                tag_uuid      TEXT    NOT NULL,
                equipment_id  INTEGER REFERENCES equipment(id),
                operation_id  INTEGER REFERENCES operations(id),
                device_id     TEXT    NOT NULL DEFAULT '',
                action        TEXT    NOT NULL DEFAULT 'scanned',
                operator      TEXT    NOT NULL DEFAULT '',
                scanned_at    TEXT    NOT NULL DEFAULT (datetime('now'))
            );

            CREATE INDEX IF NOT EXISTS idx_scan_events_scanned_at ON scan_events(scanned_at DESC);
            CREATE INDEX IF NOT EXISTS idx_scan_events_tag        ON scan_events(tag_uuid);
        """)
