# Status

The pilot is built.

- `backend/`: FastAPI and SQLite, seeded from `data/`. Read operations for the claims queue, a claim in full, policies, customers, the policy wording, handlers and the agent's instructions. Workflow operations to start a claim, record steps and decisions, pay and sign off. Paying over $1,000.00 is blocked until a handler signs off, and sign-off releases the payment. The backend never loads `data/evals/`, `data/security/` or `data/claims_manual.md`.
- `agent/`: the UnderCover Agent, built on LangChain's `create_agent` with tools that call only the backend API. Its instructions come from the backend. `run(claim_id, thread_id)` is the entry point.
- `dashboard/`: the claims queue with live statuses, each claim in full with the agent's decision, reasons and live steps, handler sign-off for over-limit payouts, and the read-only agent instructions page, in the UnderCover brand in light and dark mode.
- `e2e/`: Playwright tests for the pilot against a fresh test database on ports 8001 and 5174.

## Commands

- `npm run dev`: starts the backend on http://localhost:8000 and the dashboard on http://localhost:5173
- `uv run -m agent`: works every waiting claim in queue order
- `uv run -m agent CLM-1001`: works one claim
- `npm run check`: runs every check (ruff, pyright, pytest, ESLint, Prettier, tsc, vitest and Playwright)
- `npm run e2e`: runs the Playwright tests alone

The database is `backend/undercover.db`, or the path in `UNDERCOVER_DB` if set. Delete the file to reset; the backend recreates and reseeds it on the next request. Start `npm run dev` in one terminal and run the agent in another.

To use a free model, set `MODEL_NAME`, for example `openrouter/free`. Without it the agent uses `openai/gpt-6-luna`. `OPENROUTER_API_KEY` comes from `.env`. Free models on OpenRouter have a daily request limit; the default model uses your OpenRouter credits.

## Sign-off

A payout over $1,000.00 leaves the claim Waiting for sign-off. Open the claim in the dashboard, choose a handler under Handler sign-off and click Sign off payout. The claim becomes Decided and the payout is paid.
