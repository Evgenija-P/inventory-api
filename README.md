# inventory-api

Stock-keeping API for a small shop. This is the project skeleton: structure, database, tests and `GET /health`. There is no business logic yet.

## Requirements

- Node.js 22 or newer
- npm

## Setup

1. `npm install`
2. Copy `.env.example` to `.env`.
3. `npm run migrate`

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Start the server with reload |
| `npm start` | Start the server |
| `npm test` | Run the tests |
| `npm run typecheck` | Type-check with `tsc` |
| `npm run migrate` | Apply database migrations |
| `npm run migrate:generate` | Generate a migration from `src/db/schema.ts` |

## Endpoints

- `GET /health` returns `200 {"status":"ok"}` when the server and the database work. It returns `503 {"status":"error"}` when the database is unavailable.

## Layout

- `src/app.ts`: builds the Fastify app (used by tests).
- `src/server.ts`: reads config and starts the server.
- `src/config.ts`: reads environment variables.
- `src/db/`: database connection and schema.
- `src/routes/`: route handlers.
- `drizzle/`: SQL migrations.
- `tests/`: tests.

See `docs/adr/0001-tech-stack.md` for the stack decisions.
