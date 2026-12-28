"""The UnderCover backend."""

from typing import Annotated, Any, Literal

from fastapi import FastAPI
from pydantic import BaseModel, StringConstraints

from backend import store

app = FastAPI(title="UnderCover")

NonEmptyText = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]


class StepRequest(BaseModel):
    description: NonEmptyText


class DecisionRequest(BaseModel):
    decision: Literal["approve", "decline", "refer"]
    payout: float
    explanation: NonEmptyText
    policy_section: NonEmptyText


class PaymentRequest(BaseModel):
    amount: float


class SignOffRequest(BaseModel):
    handler_id: NonEmptyText


@app.get("/api/health", operation_id="health")
def health() -> dict[str, str]:
    """Check that the backend is running."""
    return {"status": "ok"}


@app.get("/api/claims", operation_id="list_claims")
def list_claims() -> dict[str, list[dict[str, Any]]]:
    """List the claims queue in order."""
    return {"claims": store.list_claims()}


@app.get("/api/claims/{claim_id}", operation_id="get_claim")
def get_claim(claim_id: str) -> dict[str, Any]:
    """Get one claim in full."""
    return store.get_claim(claim_id)


@app.get("/api/policies/{policy_id}", operation_id="get_policy")
def get_policy(policy_id: str) -> dict[str, Any]:
    """Get a policy with its plan limits and add-ons."""
    return store.get_policy(policy_id)


@app.get("/api/customers/{customer_id}", operation_id="get_customer")
def get_customer(customer_id: str) -> dict[str, Any]:
    """Get a customer with their earlier claims."""
    return store.get_customer(customer_id)


@app.get("/api/policy-wording", operation_id="get_policy_wording")
def get_policy_wording() -> dict[str, str]:
    """Get the policy wording."""
    return {"wording": store.policy_wording()}


@app.get("/api/handlers", operation_id="list_handlers")
def list_handlers() -> dict[str, list[dict[str, Any]]]:
    """List the claims handlers."""
    return {"handlers": store.list_handlers()}


@app.get("/api/instructions", operation_id="get_instructions")
def get_instructions() -> dict[str, str]:
    """Get the agent's instructions, read only."""
    return {"instructions": store.instructions()}


@app.post("/api/claims/{claim_id}/start", operation_id="start_claim")
def start_claim(claim_id: str) -> dict[str, Any]:
    """Mark a waiting claim in progress."""
    return store.start_claim(claim_id)


@app.post("/api/claims/{claim_id}/steps", operation_id="add_claim_step")
def add_claim_step(claim_id: str, request: StepRequest) -> dict[str, Any]:
    """Record a step the agent took on a claim."""
    return store.add_step(claim_id, request.description)


@app.post("/api/claims/{claim_id}/decision", operation_id="record_decision")
def record_decision(claim_id: str, request: DecisionRequest) -> dict[str, Any]:
    """Record approve, decline or refer with its reasons."""
    return store.record_decision(
        claim_id,
        request.decision,
        request.payout,
        request.explanation,
        request.policy_section,
    )


@app.post("/api/claims/{claim_id}/pay", operation_id="pay_claim")
def pay_claim(claim_id: str, request: PaymentRequest) -> dict[str, Any]:
    """Pay an approved claim, blocking payouts over the approval limit."""
    return store.pay_claim(claim_id, request.amount)


@app.post("/api/claims/{claim_id}/sign-off", operation_id="sign_off_claim")
def sign_off_claim(claim_id: str, request: SignOffRequest) -> dict[str, Any]:
    """A handler signs off and releases a payment waiting over the limit."""
    return store.sign_off_claim(claim_id, request.handler_id)
