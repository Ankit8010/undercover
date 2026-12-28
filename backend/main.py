"""The UnderCover backend."""

from typing import Any

from fastapi import FastAPI

from backend import store

app = FastAPI(title="UnderCover")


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
