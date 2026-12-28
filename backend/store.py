"""SQLite storage for the UnderCover backend."""

import json
import os
import sqlite3
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path
from typing import Any

from fastapi import HTTPException

PROJECT_ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = PROJECT_ROOT / "data"
INSTRUCTIONS_PATH = Path(__file__).resolve().parent / "instructions.md"
DEFAULT_DB_PATH = Path(__file__).resolve().parent / "undercover.db"

SCHEMA = """
CREATE TABLE claims (
    claim_id TEXT PRIMARY KEY,
    position INTEGER NOT NULL,
    policy_id TEXT NOT NULL,
    customer_id TEXT NOT NULL,
    claim_type TEXT NOT NULL,
    submitted_on TEXT NOT NULL,
    incident_date TEXT NOT NULL,
    incident_location TEXT NOT NULL,
    summary TEXT NOT NULL,
    story TEXT NOT NULL,
    items TEXT NOT NULL,
    amount_claimed REAL NOT NULL,
    documents TEXT NOT NULL,
    status TEXT NOT NULL,
    decision TEXT,
    payout REAL,
    explanation TEXT,
    policy_section TEXT,
    paid_amount REAL,
    paid_at TEXT,
    signed_off_by TEXT,
    signed_off_at TEXT
);
CREATE TABLE policies (
    policy_id TEXT PRIMARY KEY,
    data TEXT NOT NULL
);
CREATE TABLE customers (
    customer_id TEXT PRIMARY KEY,
    data TEXT NOT NULL
);
CREATE TABLE plans (
    plan TEXT PRIMARY KEY,
    data TEXT NOT NULL
);
CREATE TABLE add_ons (
    add_on TEXT PRIMARY KEY,
    data TEXT NOT NULL
);
CREATE TABLE handlers (
    handler_id TEXT PRIMARY KEY,
    position INTEGER NOT NULL,
    data TEXT NOT NULL
);
CREATE TABLE company (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    data TEXT NOT NULL
);
CREATE TABLE steps (
    claim_id TEXT NOT NULL REFERENCES claims (claim_id),
    sequence INTEGER NOT NULL,
    description TEXT NOT NULL,
    at TEXT NOT NULL,
    PRIMARY KEY (claim_id, sequence)
);
"""


def db_path() -> Path:
    """Return the path of the SQLite database."""
    return Path(os.getenv("UNDERCOVER_DB", str(DEFAULT_DB_PATH)))


def _read_json(path: Path) -> Any:
    return json.loads(path.read_text(encoding="utf-8"))


def _seed(conn: sqlite3.Connection) -> None:
    claims = _read_json(DATA_DIR / "claims.json")
    for position, claim in enumerate(claims):
        conn.execute(
            """INSERT INTO claims (
                claim_id, position, policy_id, customer_id, claim_type,
                submitted_on, incident_date, incident_location, summary, story,
                items, amount_claimed, documents, status
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'waiting')""",
            (
                claim["claim_id"],
                position,
                claim["policy_id"],
                claim["customer_id"],
                claim["claim_type"],
                claim["submitted_on"],
                claim["incident_date"],
                claim["incident_location"],
                claim["summary"],
                claim["story"],
                json.dumps(claim["items"]),
                claim["amount_claimed"],
                json.dumps(claim["documents"]),
            ),
        )
    for policy in _read_json(DATA_DIR / "policies.json"):
        conn.execute(
            "INSERT INTO policies (policy_id, data) VALUES (?, ?)",
            (policy["policy_id"], json.dumps(policy)),
        )
    for customer in _read_json(DATA_DIR / "customers.json"):
        conn.execute(
            "INSERT INTO customers (customer_id, data) VALUES (?, ?)",
            (customer["customer_id"], json.dumps(customer)),
        )
    plans = _read_json(DATA_DIR / "plans.json")
    for plan in plans["plans"]:
        conn.execute(
            "INSERT INTO plans (plan, data) VALUES (?, ?)",
            (plan["plan"], json.dumps(plan)),
        )
    for add_on in plans["add_ons"]:
        conn.execute(
            "INSERT INTO add_ons (add_on, data) VALUES (?, ?)",
            (add_on["add_on"], json.dumps(add_on)),
        )
    for position, handler in enumerate(_read_json(DATA_DIR / "handlers.json")):
        conn.execute(
            "INSERT INTO handlers (handler_id, position, data) VALUES (?, ?, ?)",
            (handler["handler_id"], position, json.dumps(handler)),
        )
    conn.execute(
        "INSERT INTO company (id, data) VALUES (1, ?)",
        (json.dumps(_read_json(DATA_DIR / "company.json")),),
    )


def _ensure(conn: sqlite3.Connection) -> None:
    exists = conn.execute(
        "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'claims'"
    ).fetchone()
    if exists is None:
        conn.executescript(SCHEMA)
    seeded = conn.execute("SELECT COUNT(*) FROM claims").fetchone()[0]
    if seeded == 0:
        _seed(conn)
    conn.commit()


@contextmanager
def database() -> Iterator[sqlite3.Connection]:
    """Yield a connection to the SQLite database, created and seeded if needed."""
    conn = sqlite3.connect(db_path())
    conn.row_factory = sqlite3.Row
    try:
        _ensure(conn)
        yield conn
        conn.commit()
    finally:
        conn.close()


def _row_or_404(row: sqlite3.Row | None, detail: str) -> sqlite3.Row:
    if row is None:
        raise HTTPException(status_code=404, detail=detail)
    return row


def _claim_detail(conn: sqlite3.Connection, claim_id: str) -> dict[str, Any]:
    row = _row_or_404(
        conn.execute("SELECT * FROM claims WHERE claim_id = ?", (claim_id,)).fetchone(),
        f"Claim {claim_id} was not found.",
    )
    steps = conn.execute(
        "SELECT sequence, description, at FROM steps "
        "WHERE claim_id = ? ORDER BY sequence",
        (claim_id,),
    ).fetchall()
    return {
        "claim_id": row["claim_id"],
        "policy_id": row["policy_id"],
        "customer_id": row["customer_id"],
        "claim_type": row["claim_type"],
        "submitted_on": row["submitted_on"],
        "incident_date": row["incident_date"],
        "incident_location": row["incident_location"],
        "summary": row["summary"],
        "story": row["story"],
        "items": json.loads(row["items"]),
        "amount_claimed": row["amount_claimed"],
        "documents": json.loads(row["documents"]),
        "status": row["status"],
        "decision": row["decision"],
        "payout": row["payout"],
        "explanation": row["explanation"],
        "policy_section": row["policy_section"],
        "paid_amount": row["paid_amount"],
        "paid_at": row["paid_at"],
        "signed_off_by": row["signed_off_by"],
        "signed_off_at": row["signed_off_at"],
        "steps": [dict(step) for step in steps],
    }


def list_claims() -> list[dict[str, Any]]:
    """Return the claims queue with a summary of each claim."""
    with database() as conn:
        rows = conn.execute("SELECT * FROM claims ORDER BY position").fetchall()
        customers = {
            row["customer_id"]: json.loads(row["data"])
            for row in conn.execute("SELECT customer_id, data FROM customers")
        }
    return [
        {
            "claim_id": row["claim_id"],
            "summary": row["summary"],
            "claim_type": row["claim_type"],
            "customer_name": customers[row["customer_id"]]["name"],
            "amount_claimed": row["amount_claimed"],
            "submitted_on": row["submitted_on"],
            "status": row["status"],
            "decision": row["decision"],
            "payout": row["payout"],
        }
        for row in rows
    ]


def get_claim(claim_id: str) -> dict[str, Any]:
    """Return one claim in full with its state, decision, payment and steps."""
    with database() as conn:
        return _claim_detail(conn, claim_id)


def get_policy(policy_id: str) -> dict[str, Any]:
    """Return a policy with its plan limits and add-ons."""
    with database() as conn:
        row = _row_or_404(
            conn.execute(
                "SELECT data FROM policies WHERE policy_id = ?", (policy_id,)
            ).fetchone(),
            f"Policy {policy_id} was not found.",
        )
        policy = json.loads(row["data"])
        plan_row = _row_or_404(
            conn.execute(
                "SELECT data FROM plans WHERE plan = ?", (policy["plan"],)
            ).fetchone(),
            f"Plan {policy['plan']} was not found.",
        )
        policy["plan_details"] = json.loads(plan_row["data"])
        add_ons = []
        for code in policy["add_ons"]:
            add_on_row = _row_or_404(
                conn.execute(
                    "SELECT data FROM add_ons WHERE add_on = ?", (code,)
                ).fetchone(),
                f"Add-on {code} was not found.",
            )
            add_ons.append(json.loads(add_on_row["data"]))
        policy["add_ons"] = add_ons
    return policy


def get_customer(customer_id: str) -> dict[str, Any]:
    """Return a customer with their earlier claims."""
    with database() as conn:
        row = _row_or_404(
            conn.execute(
                "SELECT data FROM customers WHERE customer_id = ?", (customer_id,)
            ).fetchone(),
            f"Customer {customer_id} was not found.",
        )
    return json.loads(row["data"])


def list_handlers() -> list[dict[str, Any]]:
    """Return the claims handlers."""
    with database() as conn:
        rows = conn.execute("SELECT data FROM handlers ORDER BY position").fetchall()
    return [json.loads(row["data"]) for row in rows]


def policy_wording() -> str:
    """Return the policy wording."""
    return (DATA_DIR / "policy_wording.md").read_text(encoding="utf-8")
