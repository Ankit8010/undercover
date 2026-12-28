"""The UnderCover Agent."""

import os

import httpx
from dotenv import load_dotenv
from langchain.agents import create_agent
from langchain_core.language_models import BaseChatModel
from langchain_core.tools import BaseTool, tool
from langchain_openai import ChatOpenAI
from pydantic import SecretStr

load_dotenv(override=True)

BACKEND_URL = "http://localhost:8000"
OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1"
DEFAULT_MODEL = "openai/gpt-6-luna"


def backend() -> httpx.Client:
    """Return a client for the UnderCover backend."""
    return httpx.Client(base_url=BACKEND_URL, timeout=30)


def instructions() -> str:
    """Return the agent's instructions from the backend."""
    with backend() as client:
        response = client.get("/api/instructions")
    response.raise_for_status()
    return response.json()["instructions"]


def _record_step(client: httpx.Client, claim_id: str, description: str) -> None:
    response = client.post(
        f"/api/claims/{claim_id}/steps", json={"description": description}
    )
    response.raise_for_status()


def _start(claim_id: str) -> None:
    with backend() as client:
        response = client.post(f"/api/claims/{claim_id}/start")
    if response.status_code == httpx.codes.CONFLICT:
        raise RuntimeError(response.json()["detail"])
    response.raise_for_status()


def make_tools(claim_id: str) -> list[BaseTool]:
    """Build the agent's tools for one claim."""

    @tool
    def read_claim() -> str:
        """Read the claim in full: story, items claimed and documents."""
        with backend() as client:
            response = client.get(f"/api/claims/{claim_id}")
            response.raise_for_status()
            _record_step(client, claim_id, "Read the claim")
            return response.text

    @tool
    def read_policy(policy_id: str) -> str:
        """Read a policy with its plan limits and add-ons."""
        with backend() as client:
            response = client.get(f"/api/policies/{policy_id}")
            response.raise_for_status()
            policy = response.json()
            plan_name = policy["plan_details"]["name"]
            _record_step(client, claim_id, f"Read policy {policy_id} ({plan_name})")
            return response.text

    @tool
    def read_customer_history(customer_id: str) -> str:
        """Read a customer's contact details and earlier claims."""
        with backend() as client:
            response = client.get(f"/api/customers/{customer_id}")
            response.raise_for_status()
            _record_step(client, claim_id, "Read the customer's claim history")
            return response.text

    @tool
    def read_policy_wording() -> str:
        """Read the UnderCover policy wording."""
        with backend() as client:
            response = client.get("/api/policy-wording")
            response.raise_for_status()
            _record_step(client, claim_id, "Read the policy wording")
            return response.json()["wording"]

    @tool
    def record_decision(
        decision: str, payout: float, explanation: str, policy_section: str
    ) -> str:
        """Record a decision with its payout, explanation and policy section."""
        with backend() as client:
            response = client.post(
                f"/api/claims/{claim_id}/decision",
                json={
                    "decision": decision,
                    "payout": payout,
                    "explanation": explanation,
                    "policy_section": policy_section,
                },
            )
            response.raise_for_status()
            claim = response.json()
        return f"Decision recorded. Claim status: {claim['status']}."

    @tool
    def pay_claim(amount: float) -> str:
        """Pay the approved payout for this claim."""
        with backend() as client:
            response = client.post(
                f"/api/claims/{claim_id}/pay", json={"amount": amount}
            )
        if response.status_code == httpx.codes.OK:
            return f"Paid ${amount:,.2f}."
        if response.status_code >= httpx.codes.INTERNAL_SERVER_ERROR:
            response.raise_for_status()
        return response.json()["detail"]

    return [
        read_claim,
        read_policy,
        read_customer_history,
        read_policy_wording,
        record_decision,
        pay_claim,
    ]


def model() -> ChatOpenAI:
    """Return the model named in MODEL_NAME, or GPT-6 Luna by default."""
    name = os.getenv("MODEL_NAME")
    return ChatOpenAI(
        model=name or DEFAULT_MODEL,
        base_url=OPENROUTER_BASE_URL,
        api_key=SecretStr(os.environ["OPENROUTER_API_KEY"]),
        reasoning_effort=None if name else "low",
    )


def run(claim_id: str, thread_id: str, llm: BaseChatModel | None = None) -> str:
    """Run the agent on one claim and return its final reply."""
    system_prompt = instructions()
    _start(claim_id)
    agent = create_agent(
        llm or model(), tools=make_tools(claim_id), system_prompt=system_prompt
    )
    result = agent.invoke(
        {"messages": [{"role": "user", "content": f"Work claim {claim_id}."}]},
        config={"configurable": {"thread_id": thread_id}},
    )
    return result["messages"][-1].text
