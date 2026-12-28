# Status

Phases 1 and 2 of the pilot are built.

- `backend/`: FastAPI and SQLite, seeded from `data/`. Read operations for the claims queue, a claim in full, policies, customers, the policy wording and handlers, plus starting a claim, recording steps and decisions, paying and handler sign-off. Paying over $1,000.00 is blocked until a handler signs off. The backend never loads `data/evals/`, `data/security/` or `data/claims_manual.md`.
- `agent/` and `dashboard/`: the hello-world skeleton remains.

## Running

- `npm run dev`: starts the backend on http://localhost:8000 and the dashboard on http://localhost:5173
- `npm run check`: runs every check (Python, TypeScript and Playwright)
- The database is `backend/undercover.db`; delete it to reseed on the next start
