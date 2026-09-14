"""Persist profile snapshots without changing the legacy account row layout."""
import json
import sqlite3
from datetime import datetime, timezone
from conf import BASE_DIR

DB_PATH = BASE_DIR / "db" / "database.db"

def read_snapshot(account_id, conn=None):
    if conn is None:
        with sqlite3.connect(str(DB_PATH)) as db:
            return read_snapshot(account_id, db)
    row = conn.execute("SELECT data FROM account_snapshots WHERE account_id = ?", (account_id,)).fetchone()
    return json.loads(row[0]) if row else {}

def save_snapshot(account_id, data):
    with sqlite3.connect(str(DB_PATH)) as conn:
        previous = read_snapshot(account_id, conn)
        # Failed/missing fields must not erase a previously collected value.
        analytics = {**previous.get("analytics", {}), **data.get("analytics", {})}
        previous.update({k: v for k, v in data.items() if v is not None and v != '' and v != [] and v != {}})
        if analytics:
            previous["analytics"] = analytics
        previous["warnings"] = data.get("warnings", [])
        previous["syncedAt"] = datetime.now(timezone.utc).isoformat()
        conn.execute("INSERT INTO account_snapshots(account_id, data) VALUES (?, ?) ON CONFLICT(account_id) DO UPDATE SET data=excluded.data", (account_id, json.dumps(previous, ensure_ascii=False)))
        for key, column in (("name", "userName"), ("avatar", "avatar"), ("stats", "stats")):
            value = data.get(key)
            if value:
                conn.execute(f"UPDATE user_info SET {column} = ? WHERE id = ?", (json.dumps(value, ensure_ascii=False) if key == "stats" else value, account_id))
    return previous
