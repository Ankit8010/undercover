"""Run the UnderCover Agent from the command line."""

import sys

from agent import main


def _work_one(claim_id: str) -> int:
    try:
        reply = main.run(claim_id, claim_id)
    except RuntimeError as error:
        print(error)
        return 1
    print(f"{claim_id}: {reply}")
    return 0


def run_cli(argv: list[str] | None = None) -> int:
    """Work one claim, or every waiting claim in queue order."""
    args = sys.argv[1:] if argv is None else argv
    if args:
        return _work_one(args[0])
    with main.backend() as client:
        response = client.get("/api/claims")
        response.raise_for_status()
        claims = response.json()["claims"]
    waiting = [claim["claim_id"] for claim in claims if claim["status"] == "waiting"]
    if not waiting:
        print("No waiting claims.")
        return 0
    for claim_id in waiting:
        if _work_one(claim_id) != 0:
            return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(run_cli())
