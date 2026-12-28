# Status

Phases 1 to 5 of the pilot are built.

- `backend/`: FastAPI and SQLite, seeded from `data/`. Read operations for the claims queue, a claim in full, policies, customers, the policy wording, handlers and the agent's instructions. Workflow operations to start a claim, record steps and decisions, pay and sign off. Paying over $1,000.00 is blocked until a handler signs off. The backend never loads `data/evals/`, `data/security/` or `data/claims_manual.md`.
- `agent/`: the UnderCover Agent with tools that call the backend API, instructions fetched from the backend, and the command line.
- `dashboard/`: the claims queue with live statuses, each claim in full with the agent's decision, reasons and live steps, handler sign-off for over-limit payouts, and the read-only agent instructions page, in the UnderCover brand in light and dark mode.
- `e2e/`: Playwright tests for the pilot against a fresh test database on their own ports.

## Running

- `npm run dev`: starts the backend on http://localhost:8000 and the dashboard on http://localhost:5173
- `uv run -m agent`: works every waiting claim in queue order
- `uv run -m agent CLM-1001`: works one claim
- `npm run check`: runs every check (Python, TypeScript and Playwright)
- The database is `backend/undercover.db`; delete it to reseed on the next start
