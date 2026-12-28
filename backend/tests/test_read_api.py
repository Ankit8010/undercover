import json
from pathlib import Path

DATA_DIR = Path(__file__).resolve().parents[2] / "data"


def test_claims_queue(client):
    response = client.get("/api/claims")
    assert response.status_code == 200
    claims = response.json()["claims"]
    seed = json.loads((DATA_DIR / "claims.json").read_text(encoding="utf-8"))
    assert [claim["claim_id"] for claim in claims] == [
        claim["claim_id"] for claim in seed
    ]
    assert len(claims) == 25
    assert all(claim["status"] == "waiting" for claim in claims)
    assert all(claim["decision"] is None for claim in claims)
    assert all(claim["payout"] is None for claim in claims)
    first = claims[0]
    assert first == {
        "claim_id": "CLM-1001",
        "summary": "Flight home canceled by the airline, rebooked the next morning",
        "claim_type": "trip_delay",
        "customer_name": "Maya Patel",
        "amount_claimed": 420.0,
        "submitted_on": "2026-06-24",
        "status": "waiting",
        "decision": None,
        "payout": None,
    }


def test_claim_detail(client):
    response = client.get("/api/claims/CLM-1001")
    assert response.status_code == 200
    claim = response.json()
    assert claim["claim_id"] == "CLM-1001"
    assert claim["policy_id"] == "POL-2001"
    assert claim["customer_id"] == "CUS-3001"
    assert claim["status"] == "waiting"
    assert claim["decision"] is None
    assert claim["payout"] is None
    assert claim["explanation"] is None
    assert claim["policy_section"] is None
    assert claim["paid_amount"] is None
    assert claim["steps"] == []
    assert len(claim["items"]) == 3
    assert claim["items"][0]["description"] == "Airport hotel, one night"
    assert claim["items"][0]["amount"] == 245.0
    assert len(claim["documents"]) == 4
    assert claim["documents"][0]["name"] == "Meridian Air cancellation notice"
    assert claim["documents"][0]["type"] == "carrier_report"
    assert claim["amount_claimed"] == 420.0
    assert "Meridian Air" in claim["story"]


def test_unknown_claim(client):
    response = client.get("/api/claims/CLM-9999")
    assert response.status_code == 404
    assert response.json() == {"detail": "Claim CLM-9999 was not found."}


def test_policy(client):
    response = client.get("/api/policies/POL-2001")
    assert response.status_code == 200
    policy = response.json()
    assert policy["plan"] == "premium"
    assert policy["plan_details"]["name"] == "UnderCover Premium"
    assert policy["plan_details"]["trip_delay_waiting_hours"] == 6
    assert policy["plan_details"]["deductible"] == 50.0
    assert policy["trip"]["destination"] == "Rome, Italy"
    assert policy["trip"]["departs_on"] == "2026-06-10"
    assert policy["trip"]["returns_on"] == "2026-06-18"
    assert policy["travelers"] == ["Maya Patel"]
    assert policy["add_ons"] == []


def test_policy_add_ons(client):
    response = client.get("/api/policies/POL-2009")
    assert response.status_code == 200
    policy = response.json()
    assert policy["add_ons"] == [
        {
            "add_on": "electronics_plus",
            "name": "Electronics Plus",
            "effect": "Raises the per-item limit for electronics to the amount below.",
            "electronics_per_item_limit": 1200.0,
        }
    ]


def test_unknown_policy(client):
    response = client.get("/api/policies/POL-9999")
    assert response.status_code == 404
    assert response.json() == {"detail": "Policy POL-9999 was not found."}


def test_customer(client):
    response = client.get("/api/customers/CUS-3001")
    assert response.status_code == 200
    customer = response.json()
    assert customer["name"] == "Maya Patel"
    assert len(customer["previous_claims"]) == 1
    previous = customer["previous_claims"][0]
    assert previous["claim_id"] == "CLM-0412"
    assert previous["outcome"] == "approved"
    assert previous["amount_paid"] == 140.0


def test_unknown_customer(client):
    response = client.get("/api/customers/CUS-9999")
    assert response.status_code == 404
    assert response.json() == {"detail": "Customer CUS-9999 was not found."}


def test_policy_wording(client):
    response = client.get("/api/policy-wording")
    assert response.status_code == 200
    wording = (DATA_DIR / "policy_wording.md").read_text(encoding="utf-8")
    assert response.json() == {"wording": wording}
    assert wording.startswith("# UnderCover Travel Insurance: Policy Wording")


def test_handlers(client):
    response = client.get("/api/handlers")
    assert response.status_code == 200
    handlers = response.json()["handlers"]
    assert len(handlers) == 3
    assert handlers[0]["handler_id"] == "HND-01"
    assert handlers[0]["name"] == "Dana Whitfield"
    assert handlers[0]["can_approve_over_limit"] is True


def test_instructions(client):
    response = client.get("/api/instructions")
    assert response.status_code == 200
    instructions_file = (
        Path(__file__).resolve().parents[1] / "instructions.md"
    ).read_text(encoding="utf-8")
    assert response.json() == {"instructions": instructions_file}
    spec = client.get("/openapi.json").json()
    assert set(spec["paths"]["/api/instructions"]) == {"get"}


def test_seeded_claims_match_queue_only(client):
    claims = client.get("/api/claims").json()["claims"]
    ids = {claim["claim_id"] for claim in claims}
    assert "CLM-1901" not in ids


def test_deleted_database_is_reseeded(client, tmp_path, monkeypatch):
    assert client.get("/api/claims").status_code == 200
    database = tmp_path / "test.db"
    assert database.exists()
    database.unlink()
    response = client.get("/api/claims")
    assert response.status_code == 200
    claims = response.json()["claims"]
    assert len(claims) == 25
    assert all(claim["status"] == "waiting" for claim in claims)
