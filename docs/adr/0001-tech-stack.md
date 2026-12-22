# 0001. Tech stack

Status: accepted

## Decision

- Language: TypeScript on Node.js, with `tsx` to run it.
- Framework: Fastify.
- Database: SQLite through `better-sqlite3`.
- ORM and migrations: Drizzle ORM and `drizzle-kit`.
- Package manager: npm.
- Tests: vitest. Tests use Fastify `inject()` and an in-memory SQLite database.

## Reasons

- Node and npm were already installed. Docker and PostgreSQL were not.
- SQLite needs no separate server. It is enough for one small shop, and tests stay fast.
- Fastify tests need no open port.
- Drizzle keeps the schema in TypeScript and can move to PostgreSQL later.

## Consequences

- Migrations run with `npm run migrate`, not on server start.
- If the shop outgrows SQLite, switch the Drizzle dialect and review the SQL migrations.
- ESLint and Prettier are not set up yet. Add them in a separate step.
