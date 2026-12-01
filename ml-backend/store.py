"""SQLite persistence: sensor readings, device command queue, settings."""
import contextlib
import json
import os
import sqlite3
import threading
import time

DB_PATH = os.getenv("KRISHI_DB", os.path.join(os.path.dirname(os.path.abspath(__file__)), "krishi.db"))
_lock = threading.Lock()

DEFAULT_SETTINGS = {
    "mode": "auto",            # auto = backend may start the water pump; manual = only user commands
    "auto_water": True,
    "moisture_low": 30,        # % - start watering below this
    "water_seconds": 30,       # auto-watering run time
    "water_cooldown_min": 10,  # minimum gap between auto runs
    "crop": "Cotton",
    "soil_color": "Black",
    "latitude": 21.1458,       # Nagpur
    "longitude": 79.0882,
}

# Hard safety caps on any single relay run (seconds). The firmware enforces them too.
MAX_SECONDS = {"water": 3600, "nitrogen": 60, "phosphorus": 60, "potassium": 60, "pesticide": 60}
ACTUATORS = list(MAX_SECONDS.keys())


@contextlib.contextmanager
def _conn():
    """Commit on success, always close (sqlite3's own `with` never closes)."""
    c = sqlite3.connect(DB_PATH, timeout=10)
    c.row_factory = sqlite3.Row
    try:
        with c:
            yield c
    finally:
        c.close()


def init():
    with _lock, _conn() as c:
        c.executescript(
            """
            CREATE TABLE IF NOT EXISTS readings(
              id INTEGER PRIMARY KEY AUTOINCREMENT, ts REAL, device_id TEXT,
              nitrogen REAL, phosphorus REAL, potassium REAL,
              moisture REAL, moisture_raw INTEGER, relays TEXT, recommendation TEXT);
            CREATE TABLE IF NOT EXISTS commands(
              id INTEGER PRIMARY KEY AUTOINCREMENT, ts REAL, actuator TEXT, on_state INTEGER,
              duration_sec INTEGER, source TEXT, delivered_ts REAL);
            CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT);
            """
        )


# ---------- settings ----------
def get_settings() -> dict:
    with _lock, _conn() as c:
        rows = c.execute("SELECT key, value FROM settings").fetchall()
    out = dict(DEFAULT_SETTINGS)
    for r in rows:
        out[r["key"]] = json.loads(r["value"])
    return out


def set_settings(values: dict) -> dict:
    with _lock, _conn() as c:
        for k, v in values.items():
            if k in DEFAULT_SETTINGS:
                c.execute("INSERT OR REPLACE INTO settings(key, value) VALUES(?,?)", (k, json.dumps(v)))
    return get_settings()


# ---------- readings ----------
def add_reading(device_id, n, p, k, moisture, moisture_raw, relays, recommendation):
    with _lock, _conn() as c:
        c.execute(
            "INSERT INTO readings(ts, device_id, nitrogen, phosphorus, potassium, moisture, moisture_raw, relays, recommendation)"
            " VALUES(?,?,?,?,?,?,?,?,?)",
            (time.time(), device_id, n, p, k, moisture, moisture_raw,
             json.dumps(relays), json.dumps(recommendation)),
        )
        # keep the table small
        c.execute("DELETE FROM readings WHERE id < (SELECT MAX(id) FROM readings) - 5000")


def _row_to_reading(r):
    d = dict(r)
    d["relays"] = json.loads(d["relays"]) if d.get("relays") else None
    d["recommendation"] = json.loads(d["recommendation"]) if d.get("recommendation") else None
    d["age_sec"] = round(time.time() - d["ts"], 1)
    return d


def latest_reading():
    with _lock, _conn() as c:
        r = c.execute("SELECT * FROM readings ORDER BY id DESC LIMIT 1").fetchone()
    return _row_to_reading(r) if r else None


def history(limit=60):
    with _lock, _conn() as c:
        rows = c.execute("SELECT * FROM readings ORDER BY id DESC LIMIT ?", (limit,)).fetchall()
    return [_row_to_reading(r) for r in reversed(rows)]


# ---------- command queue ----------
def queue_command(actuator, on, duration_sec, source="user"):
    if actuator not in ACTUATORS:
        raise ValueError(f"Unknown actuator '{actuator}'. Use one of {ACTUATORS}")
    duration = int(duration_sec or 0)
    if on:
        duration = max(1, min(duration or 5, MAX_SECONDS[actuator]))
    with _lock, _conn() as c:
        # a newer command for the same actuator supersedes undelivered older ones
        c.execute("DELETE FROM commands WHERE actuator=? AND delivered_ts IS NULL", (actuator,))
        cur = c.execute(
            "INSERT INTO commands(ts, actuator, on_state, duration_sec, source) VALUES(?,?,?,?,?)",
            (time.time(), actuator, 1 if on else 0, duration, source),
        )
    return {"id": cur.lastrowid, "actuator": actuator, "on": bool(on), "duration_sec": duration, "source": source}


def pop_pending_commands():
    with _lock, _conn() as c:
        rows = c.execute("SELECT * FROM commands WHERE delivered_ts IS NULL ORDER BY id").fetchall()
        now = time.time()
        out = []
        for r in rows:
            c.execute("UPDATE commands SET delivered_ts=? WHERE id=?", (now, r["id"]))
            if now - r["ts"] > 120:  # stale (device was offline) - never start a pump late
                continue
            out.append({"id": r["id"], "actuator": r["actuator"], "on": bool(r["on_state"]),
                        "duration_sec": r["duration_sec"]})
    return out


def pending_count():
    with _lock, _conn() as c:
        return c.execute("SELECT COUNT(*) FROM commands WHERE delivered_ts IS NULL").fetchone()[0]


def last_command_time(actuator, source=None):
    q = "SELECT MAX(ts) FROM commands WHERE actuator=? AND on_state=1"
    args = [actuator]
    if source:
        q += " AND source=?"
        args.append(source)
    with _lock, _conn() as c:
        return c.execute(q, args).fetchone()[0]


def recent_commands(limit=15):
    with _lock, _conn() as c:
        rows = c.execute("SELECT * FROM commands ORDER BY id DESC LIMIT ?", (limit,)).fetchall()
    return [
        {"id": r["id"], "ts": r["ts"], "actuator": r["actuator"], "on": bool(r["on_state"]),
         "duration_sec": r["duration_sec"], "source": r["source"], "delivered": r["delivered_ts"] is not None}
        for r in rows
    ]
