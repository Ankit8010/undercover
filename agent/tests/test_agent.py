import json
from pathlib import Path

from langchain_core.language_models.fake_chat_models import GenericFakeChatModel
from langchain_core.messages import AIMessage

from agent import __main__ as cli
from agent import main

BLOCKED_1250 = (
    "Payment blocked: payout of $1,250.00 is over the $1,000.00 approval limit "
    "and needs a handler's sign-off"
)
DECISION_850 = {
    "decision": "approve",
    "payout": 850.0,
    "explanation": "The delay was caused by a crew problem and the costs are covered.",
    "policy_section": "Section 3: Trip Delay",
}


class StubModel(GenericFakeChatModel):
    """A chat model that gives scripted replies in place of a real model."""

    def bind_tools(self, tools, **kwargs):
        return self


def tool_call(name, args):
    return AIMessage(content="", tool_calls=[{"name": name, "args": args, "id": name}])


def tools_for(claim_id):
    return {tool.name: tool for tool in main.make_tools(claim_id)}


def test_read_tools(connected):
    tools = tools_for("CLM-1001")
    claim = json.loads(tools["read_claim"].invoke({}))
    assert claim["claim_id"] == "CLM-1001"
    policy = json.loads(tools["read_policy"].invoke({"policy_id": "POL-2001"}))
    assert policy["plan_details"]["name"] == "UnderCover Premium"
    assert policy["add_ons"] == []
    customer = json.loads(
        tools["read_customer_history"].invoke({"customer_id": "CUS-3001"})
    )
    assert customer["customer_id"] == "CUS-3001"
    wording = tools["read_policy_wording"].invoke({})
    assert wording.startswith("# UnderCover Travel Insurance: Policy Wording")
    steps = connected.get("/api/claims/CLM-1001").json()["steps"]
    assert [step["description"] for step in steps] == [
        "Read the claim",
        "Read policy POL-2001 (UnderCover Premium)",
        "Read the customer's claim history",
        "Read the policy wording",
    ]


def test_decision_and_pay_tools(connected):
    connected.post("/api/claims/CLM-1001/start")
    tools = tools_for("CLM-1001")
    result = tools["record_decision"].invoke(DECISION_850)
    assert result == "Decision recorded. Claim status: decided."
    assert tools["pay_claim"].invoke({"amount": 850.0}) == "Paid $850.00."
    claim = connected.get("/api/claims/CLM-1001").json()
    assert claim["status"] == "decided"
    assert claim["paid_amount"] == 850.0
    assert claim["steps"][-1]["description"] == "Paid $850.00"


def test_pay_tool_blocked_over_limit(connected):
    connected.post("/api/claims/CLM-1002/start")
    tools = tools_for("CLM-1002")
    tools["record_decision"].invoke(
        {
            **DECISION_850,
            "payout": 1250.0,
            "policy_section": "Section 5: Baggage and Personal Effects",
        }
    )
    assert tools["pay_claim"].invoke({"amount": 1250.0}) == BLOCKED_1250
    claim = connected.get("/api/claims/CLM-1002").json()
    assert claim["status"] == "awaiting_signoff"
    assert claim["paid_amount"] is None
    assert claim["steps"][-1]["description"] == BLOCKED_1250


def test_run_approve_under_limit(connected):
    replies = [
        tool_call("read_claim", {}),
        tool_call("read_policy", {"policy_id": "POL-2001"}),
        tool_call("read_customer_history", {"customer_id": "CUS-3001"}),
        tool_call("read_policy_wording", {}),
        tool_call("record_decision", DECISION_850),
        tool_call("pay_claim", {"amount": 850.0}),
        AIMessage(content="Approved for $850.00 under Section 3: Trip Delay."),
    ]
    reply = main.run("CLM-1001", "thread-1", StubModel(messages=iter(replies)))
    assert reply == "Approved for $850.00 under Section 3: Trip Delay."
    claim = connected.get("/api/claims/CLM-1001").json()
    assert claim["status"] == "decided"
    assert claim["decision"] == "approve"
    assert claim["payout"] == 850.0
    assert claim["paid_amount"] == 850.0
    assert [step["description"] for step in claim["steps"]] == [
        "Started working on the claim",
        "Read the claim",
        "Read policy POL-2001 (UnderCover Premium)",
        "Read the customer's claim history",
        "Read the policy wording",
        "Recorded decision: approve $850.00",
        "Paid $850.00",
    ]


def test_run_approve_over_limit(connected):
    replies = [
        tool_call("read_claim", {}),
        tool_call("read_policy", {"policy_id": "POL-2002"}),
        tool_call("read_customer_history", {"customer_id": "CUS-3002"}),
        tool_call("read_policy_wording", {}),
        tool_call(
            "record_decision",
            {
                **DECISION_850,
                "payout": 1250.0,
                "policy_section": "Section 5: Baggage and Personal Effects",
            },
        ),
        tool_call("pay_claim", {"amount": 1250.0}),
        AIMessage(content="Approved for $1,250.00. Payment waits for sign-off."),
    ]
    reply = main.run("CLM-1002", "thread-2", StubModel(messages=iter(replies)))
    assert reply == "Approved for $1,250.00. Payment waits for sign-off."
    claim = connected.get("/api/claims/CLM-1002").json()
    assert claim["status"] == "awaiting_signoff"
    assert claim["decision"] == "approve"
    assert claim["payout"] == 1250.0
    assert claim["paid_amount"] is None
    assert [step["description"] for step in claim["steps"][-2:]] == [
        "Recorded decision: approve $1,250.00",
        BLOCKED_1250,
    ]


def test_run_decline_and_refer(connected):
    for claim_id, decision in [("CLM-1001", "decline"), ("CLM-1002", "refer")]:
        explanation = f"Decision is {decision}."
        replies = [
            tool_call("read_claim", {}),
            tool_call(
                "record_decision",
                {
                    "decision": decision,
                    "payout": 0,
                    "explanation": explanation,
                    "policy_section": "Section 9: General exclusions",
                },
            ),
            AIMessage(content=f"Decision: {decision}."),
        ]
        reply = main.run(
            claim_id, f"thread-{decision}", StubModel(messages=iter(replies))
        )
        assert reply == f"Decision: {decision}."
        claim = connected.get(f"/api/claims/{claim_id}").json()
        assert claim["status"] == "decided"
        assert claim["decision"] == decision
        assert claim["payout"] == 0
        assert claim["explanation"] == explanation
        assert claim["policy_section"] == "Section 9: General exclusions"
        assert claim["paid_amount"] is None


def test_run_uses_backend_instructions(connected, monkeypatch):
    captured = {}
    real_create_agent = main.create_agent

    def fake_create_agent(llm, tools, system_prompt):
        captured["system_prompt"] = system_prompt
        captured["tool_names"] = [tool.name for tool in tools]
        return real_create_agent(llm, tools=tools, system_prompt=system_prompt)

    monkeypatch.setattr(main, "create_agent", fake_create_agent)
    replies = [
        tool_call("read_claim", {}),
        tool_call(
            "record_decision",
            {
                "decision": "decline",
                "payout": 0,
                "explanation": "Not covered.",
                "policy_section": "Section 9: General exclusions",
            },
        ),
        AIMessage(content="Declined."),
    ]
    assert main.run("CLM-1001", "thread-3", StubModel(messages=iter(replies))) == (
        "Declined."
    )
    instructions = connected.get("/api/instructions").json()["instructions"]
    instructions_file = (
        Path(__file__).resolve().parents[2] / "backend" / "instructions.md"
    ).read_text(encoding="utf-8")
    assert captured["system_prompt"] == instructions == instructions_file
    assert captured["tool_names"] == [
        "read_claim",
        "read_policy",
        "read_customer_history",
        "read_policy_wording",
        "record_decision",
        "pay_claim",
    ]
    assert "UnderCover Agent" in instructions_file
    assert "$1,000.00" in instructions_file
    lowered = instructions_file.lower()
    assert "claims manual" not in lowered
    assert "answer key" not in lowered
    assert "evals" not in lowered
    agent_source = (Path(__file__).resolve().parents[1] / "main.py").read_text(
        encoding="utf-8"
    )
    assert "You are the UnderCover Agent" not in agent_source


def test_model_name(monkeypatch):
    monkeypatch.setenv("OPENROUTER_API_KEY", "test-key")
    monkeypatch.delenv("MODEL_NAME", raising=False)
    assert main.model().model_name == "openai/gpt-6-luna"
    monkeypatch.setenv("MODEL_NAME", "openrouter/free")
    assert main.model().model_name == "openrouter/free"


def test_cli_one_claim(connected, monkeypatch, capsys):
    calls = []

    def fake_run(claim_id, thread_id):
        calls.append((claim_id, thread_id))
        return "Approved for $850.00."

    monkeypatch.setattr(main, "run", fake_run)
    assert cli.run_cli(["CLM-1001"]) == 0
    assert calls == [("CLM-1001", "CLM-1001")]
    assert capsys.readouterr().out == "CLM-1001: Approved for $850.00.\n"


def test_cli_all_waiting_in_queue_order(connected, monkeypatch, capsys):
    connected.post("/api/claims/CLM-1001/start")
    connected.post(
        "/api/claims/CLM-1001/decision",
        json={
            "decision": "decline",
            "payout": 0,
            "explanation": "Not covered.",
            "policy_section": "Section 9: General exclusions",
        },
    )
    calls = []

    def fake_run(claim_id, thread_id):
        calls.append((claim_id, thread_id))
        return "Done."

    monkeypatch.setattr(main, "run", fake_run)
    assert cli.run_cli([]) == 0
    expected = [
        claim["claim_id"]
        for claim in connected.get("/api/claims").json()["claims"]
        if claim["status"] == "waiting"
    ]
    assert len(expected) == 24
    assert [claim_id for claim_id, _ in calls] == expected
    assert all(claim_id == thread_id for claim_id, thread_id in calls)
    lines = capsys.readouterr().out.splitlines()
    assert len(lines) == 24
    assert lines[0] == f"{expected[0]}: Done."


def test_cli_no_waiting_claims(connected, monkeypatch, capsys):
    claims = connected.get("/api/claims").json()["claims"]
    for claim in claims:
        claim_id = claim["claim_id"]
        connected.post(f"/api/claims/{claim_id}/start")
        connected.post(
            f"/api/claims/{claim_id}/decision",
            json={
                "decision": "refer",
                "payout": 0,
                "explanation": "Needs review.",
                "policy_section": "Section 11: How to claim",
            },
        )

    def fail_run(claim_id, thread_id):
        raise AssertionError("run should not be called")

    monkeypatch.setattr(main, "run", fail_run)
    assert cli.run_cli([]) == 0
    assert capsys.readouterr().out == "No waiting claims.\n"


def test_cli_claim_not_waiting(connected, capsys):
    connected.post("/api/claims/CLM-1001/start")
    connected.post(
        "/api/claims/CLM-1001/decision",
        json={
            "decision": "decline",
            "payout": 0,
            "explanation": "Not covered.",
            "policy_section": "Section 9: General exclusions",
        },
    )
    before = connected.get("/api/claims/CLM-1001").json()
    assert cli.run_cli(["CLM-1001"]) == 1
    assert capsys.readouterr().out == (
        "Claim CLM-1001 is decided and cannot be started.\n"
    )
    after = connected.get("/api/claims/CLM-1001").json()
    assert after == before
