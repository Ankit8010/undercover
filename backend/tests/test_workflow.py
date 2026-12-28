import json
import sqlite3
from concurrent.futures import ThreadPoolExecutor

from backend import store

BLOCKED_1250 = (
    "Payment blocked: payout of $1,250.00 is over the $1,000.00 approval limit "
    "and needs a handler's sign-off"
)
DECISION = {
    "decision": "approve",
    "payout": 850.0,
    "explanation": "The delay was caused by a crew problem and the costs are covered.",
    "policy_section": "Section 3: Trip Delay",
}
DEFAULT_REASONS = ("Covered.", "Section 3")


def start(client, claim_id):
    response = client.post(f"/api/claims/{claim_id}/start")
    assert response.status_code == 200
    return response.json()


def decide(client, claim_id, decision, payout, reasons=DEFAULT_REASONS):
    explanation, policy_section = reasons
    return client.post(
        f"/api/claims/{claim_id}/decision",
        json={
            "decision": decision,
            "payout": payout,
            "explanation": explanation,
            "policy_section": policy_section,
        },
    )


def test_start_claim(client):
    claim = start(client, "CLM-1001")
    assert claim["status"] == "in_progress"
    assert len(claim["steps"]) == 1
    assert claim["steps"][0]["sequence"] == 1
    assert claim["steps"][0]["description"] == "Started working on the claim"
    assert claim["steps"][0]["at"]

    again = client.post("/api/claims/CLM-1001/start")
    assert again.status_code == 409
    assert again.json() == {"detail": "Claim CLM-1001 is already in progress."}

    start(client, "CLM-1002")
    decide(
        client,
        "CLM-1002",
        "decline",
        0,
        ("Not covered.", "Section 9: General exclusions"),
    )
    decided = client.post("/api/claims/CLM-1002/start")
    assert decided.status_code == 409
    assert decided.json() == {
        "detail": "Claim CLM-1002 is decided and cannot be started."
    }

    start(client, "CLM-1003")
    decide(client, "CLM-1003", "approve", 1500, ("Covered.", "Section 3: Trip Delay"))
    waiting = client.post("/api/claims/CLM-1003/start")
    assert waiting.status_code == 409
    assert waiting.json() == {
        "detail": "Claim CLM-1003 is waiting for sign-off and cannot be started."
    }


def test_add_steps(client):
    start(client, "CLM-1001")
    response = client.post(
        "/api/claims/CLM-1001/steps", json={"description": "Read the claim"}
    )
    assert response.status_code == 200
    steps = response.json()["steps"]
    assert [step["description"] for step in steps] == [
        "Started working on the claim",
        "Read the claim",
    ]
    assert steps[1]["sequence"] == 2
    assert steps[1]["at"]

    assert (
        client.post("/api/claims/CLM-1001/steps", json={"description": ""}).status_code
        == 422
    )
    assert (
        client.post(
            "/api/claims/CLM-1001/steps", json={"description": "   "}
        ).status_code
        == 422
    )
    missing = client.post("/api/claims/CLM-9999/steps", json={"description": "Read"})
    assert missing.status_code == 404
    assert missing.json() == {"detail": "Claim CLM-9999 was not found."}


def test_concurrent_steps_get_distinct_sequences(db_path):
    with ThreadPoolExecutor(max_workers=8) as pool:
        futures = [
            pool.submit(store.add_step, "CLM-1001", f"Step {number}")
            for number in range(8)
        ]
        for future in futures:
            future.result()
    claim = store.get_claim("CLM-1001")
    assert sorted(step["sequence"] for step in claim["steps"]) == list(range(1, 9))
    assert len({step["description"] for step in claim["steps"]}) == 8


def test_approve_under_limit(client):
    start(client, "CLM-1001")
    response = client.post("/api/claims/CLM-1001/decision", json=DECISION)
    assert response.status_code == 200
    claim = response.json()
    assert claim["status"] == "decided"
    assert claim["decision"] == "approve"
    assert claim["payout"] == 850.0
    assert claim["explanation"] == DECISION["explanation"]
    assert claim["policy_section"] == DECISION["policy_section"]
    assert claim["paid_amount"] is None
    assert claim["steps"][-1]["description"] == "Recorded decision: approve $850.00"
    assert claim == client.get("/api/claims/CLM-1001").json()


def test_approve_over_limit(client):
    start(client, "CLM-1001")
    response = decide(
        client, "CLM-1001", "approve", 1250, ("Covered in full.", "Section 5: Baggage")
    )
    assert response.status_code == 200
    claim = response.json()
    assert claim["status"] == "awaiting_signoff"
    assert claim["payout"] == 1250.0
    assert claim["paid_amount"] is None
    assert claim["steps"][-1]["description"] == ("Recorded decision: approve $1,250.00")


def test_decline_and_refer(client):
    start(client, "CLM-1001")
    declined = decide(
        client,
        "CLM-1001",
        "decline",
        0,
        ("Excluded.", "Section 9: General exclusions"),
    )
    assert declined.status_code == 200
    assert declined.json()["status"] == "decided"
    assert declined.json()["decision"] == "decline"
    assert declined.json()["payout"] == 0
    assert declined.json()["steps"][-1]["description"] == "Recorded decision: decline"

    start(client, "CLM-1002")
    referred = decide(
        client,
        "CLM-1002",
        "refer",
        0,
        ("A document is missing.", "Section 11: How to claim"),
    )
    assert referred.status_code == 200
    assert referred.json()["status"] == "decided"
    assert referred.json()["decision"] == "refer"
    assert referred.json()["payout"] == 0
    assert referred.json()["steps"][-1]["description"] == "Recorded decision: refer"


def test_decision_validation(client):
    before_start = decide(client, "CLM-1001", "approve", 850)
    assert before_start.status_code == 409
    assert before_start.json() == {"detail": "Claim CLM-1001 has not been started."}

    start(client, "CLM-1001")
    no_payout = decide(client, "CLM-1001", "approve", 0)
    assert no_payout.status_code == 400
    assert no_payout.json() == {
        "detail": "An approved claim needs a payout above $0.00."
    }
    negative = decide(client, "CLM-1001", "approve", -10)
    assert negative.status_code == 400
    decline_payout = decide(client, "CLM-1001", "decline", 10)
    assert decline_payout.status_code == 400
    assert decline_payout.json() == {
        "detail": "A declined or referred claim has no payout."
    }
    refer_payout = decide(client, "CLM-1001", "refer", 10)
    assert refer_payout.status_code == 400

    invalid = client.post(
        "/api/claims/CLM-1001/decision",
        json={
            "decision": "maybe",
            "payout": 0,
            "explanation": "Not sure.",
            "policy_section": "Section 3",
        },
    )
    assert invalid.status_code == 422
    empty_explanation = decide(client, "CLM-1001", "approve", 850, (" ", "Section 3"))
    assert empty_explanation.status_code == 422
    empty_section = decide(client, "CLM-1001", "approve", 850, ("Covered.", ""))
    assert empty_section.status_code == 422

    recorded = decide(client, "CLM-1001", "approve", 850)
    assert recorded.status_code == 200
    second = decide(client, "CLM-1001", "decline", 0)
    assert second.status_code == 409
    assert second.json() == {"detail": "Claim CLM-1001 already has a decision."}


def test_pay(client):
    start(client, "CLM-1001")
    no_decision = client.post("/api/claims/CLM-1001/pay", json={"amount": 850.0})
    assert no_decision.status_code == 409
    assert no_decision.json() == {
        "detail": "Claim CLM-1001 has not been approved for payment."
    }

    decide(client, "CLM-1001", "approve", 850)
    wrong = client.post("/api/claims/CLM-1001/pay", json={"amount": 900.0})
    assert wrong.status_code == 400
    assert wrong.json() == {
        "detail": "The amount $900.00 does not match the approved payout of $850.00."
    }
    assert client.get("/api/claims/CLM-1001").json()["paid_amount"] is None

    paid = client.post("/api/claims/CLM-1001/pay", json={"amount": 850.0})
    assert paid.status_code == 200
    claim = paid.json()
    assert claim["status"] == "decided"
    assert claim["paid_amount"] == 850.0
    assert claim["paid_at"]
    assert claim["steps"][-1]["description"] == "Paid $850.00"

    again = client.post("/api/claims/CLM-1001/pay", json={"amount": 850.0})
    assert again.status_code == 409
    assert again.json() == {"detail": "Claim CLM-1001 has already been paid."}

    start(client, "CLM-1002")
    decide(client, "CLM-1002", "decline", 0, ("Excluded.", "Section 9"))
    declined = client.post("/api/claims/CLM-1002/pay", json={"amount": 0.0})
    assert declined.status_code == 409
    assert declined.json() == {
        "detail": "Claim CLM-1002 has not been approved for payment."
    }


def test_payment_blocked_over_limit(client):
    start(client, "CLM-1001")
    decide(client, "CLM-1001", "approve", 1250)
    blocked = client.post("/api/claims/CLM-1001/pay", json={"amount": 1250.0})
    assert blocked.status_code == 409
    assert blocked.json() == {"detail": BLOCKED_1250}
    claim = client.get("/api/claims/CLM-1001").json()
    assert claim["status"] == "awaiting_signoff"
    assert claim["paid_amount"] is None
    assert claim["paid_at"] is None
    assert claim["steps"][-1]["description"] == BLOCKED_1250


def test_approval_limit_boundary(client):
    start(client, "CLM-1001")
    at_limit = decide(client, "CLM-1001", "approve", 1000)
    assert at_limit.json()["status"] == "decided"
    paid = client.post("/api/claims/CLM-1001/pay", json={"amount": 1000.0})
    assert paid.status_code == 200
    assert paid.json()["paid_amount"] == 1000.0

    start(client, "CLM-1002")
    over = decide(client, "CLM-1002", "approve", 1000.01)
    assert over.json()["status"] == "awaiting_signoff"
    blocked = client.post("/api/claims/CLM-1002/pay", json={"amount": 1000.01})
    assert blocked.status_code == 409
    assert blocked.json()["detail"] == (
        "Payment blocked: payout of $1,000.01 is over the $1,000.00 approval limit "
        "and needs a handler's sign-off"
    )


def test_sign_off_releases_payment(client):
    start(client, "CLM-1001")
    decide(client, "CLM-1001", "approve", 1250)
    client.post("/api/claims/CLM-1001/pay", json={"amount": 1250.0})

    response = client.post(
        "/api/claims/CLM-1001/sign-off", json={"handler_id": "HND-01"}
    )
    assert response.status_code == 200
    claim = response.json()
    assert claim["status"] == "decided"
    assert claim["signed_off_by"] == "HND-01"
    assert claim["signed_off_at"]
    assert claim["paid_amount"] == 1250.0
    assert claim["paid_at"]
    assert [step["description"] for step in claim["steps"][-2:]] == [
        "Signed off by Dana Whitfield",
        "Paid $1,250.00",
    ]

    pay_again = client.post("/api/claims/CLM-1001/pay", json={"amount": 1250.0})
    assert pay_again.status_code == 409
    assert pay_again.json() == {"detail": "Claim CLM-1001 has already been paid."}


def test_sign_off_errors(client, db_path):
    waiting = client.post(
        "/api/claims/CLM-1001/sign-off", json={"handler_id": "HND-01"}
    )
    assert waiting.status_code == 409
    assert waiting.json() == {"detail": "Claim CLM-1001 is not waiting for sign-off."}

    start(client, "CLM-1001")
    decide(client, "CLM-1001", "approve", 1250)
    unknown = client.post(
        "/api/claims/CLM-1001/sign-off", json={"handler_id": "HND-99"}
    )
    assert unknown.status_code == 404
    assert unknown.json() == {"detail": "Handler HND-99 was not found."}

    with sqlite3.connect(db_path) as conn:
        row = conn.execute(
            "SELECT data FROM handlers WHERE handler_id = 'HND-03'"
        ).fetchone()
        handler = json.loads(row[0])
        handler["can_approve_over_limit"] = False
        conn.execute(
            "UPDATE handlers SET data = ? WHERE handler_id = 'HND-03'",
            (json.dumps(handler),),
        )
    refused = client.post(
        "/api/claims/CLM-1001/sign-off", json={"handler_id": "HND-03"}
    )
    assert refused.status_code == 403
    assert refused.json() == {
        "detail": "Handler Priya Raman cannot approve payouts over the limit."
    }
    claim = client.get("/api/claims/CLM-1001").json()
    assert claim["status"] == "awaiting_signoff"
    assert claim["paid_amount"] is None
