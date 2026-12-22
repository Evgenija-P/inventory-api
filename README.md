# inventory-api

Stock-keeping API for a small shop. Authentication is in place: every endpoint requires a login except `GET /health` and `POST /auth/login`.

## Requirements

- Node.js 22 or newer
- npm

## Setup

1. `npm install`
2. Copy `.env.example` to `.env`.
3. `npm run migrate`
4. Create the first Employee: `npm run create-employee -- <username>`. The tool asks for the password without showing it. You can also pipe it in: `echo "$PASSWORD" | npm run create-employee -- <username>`.

## Environment variables

Set them in `.env` (see `.env.example`). An invalid value stops startup with an error.

| Variable | Default | Meaning |
|---|---|---|
| `HOST` | `127.0.0.1` | Address to listen on |
| `PORT` | `3000` | Port to listen on |
| `DATABASE_URL` | `./data/inventory.db` | SQLite file path |
| `SESSION_IDLE_HOURS` | `12` | A Session ends after this many hours without requests. Must be greater than 0. |
| `SESSION_MAX_DAYS` | `7` | A Session ends this many days after login, even if active. Must be greater than 0. |

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Start the server with reload |
| `npm start` | Start the server |
| `npm test` | Run the tests |
| `npm run typecheck` | Type-check with `tsc` |
| `npm run create-employee -- <username>` | Create an Employee from the command line |
| `npm run migrate` | Apply database migrations |
| `npm run migrate:generate` | Generate a migration from `src/db/schema.ts` |

## Endpoints

- `GET /health` returns `200 {"status":"ok"}` when the server and the database work. It returns `503 {"status":"error"}` when the database is unavailable.

- `POST /auth/login` (public). Body: `{"username","password"}`. The Username ignores letter case. Returns `200 {"token","expiresAt"}`. Bad credentials (wrong password or unknown Username) return the same `401`. A body without both fields returns `400`. Login is throttled: after 10 failed attempts within 15 minutes for the same pair of client address and Username (letter case ignored), the next attempt returns `429` with a `Retry-After` header (seconds). While throttled, even the correct password does not log in, and the answer is the same for known and unknown Usernames. Other Usernames, and the same Username from another address, are not affected. A successful login resets the counter for its pair. The counter is kept in memory and resets when the server restarts. Behind a reverse proxy, the client address is the proxy address, because the proxy headers are not trusted.
- `POST /auth/logout` (protected) ends the current Session and returns `204`. The token then returns `401` on every protected endpoint, including a second logout. Other Sessions of the same Employee keep working.
- `GET /auth/me` (protected) returns `{"id","username"}` of the logged-in Employee.
- `POST /employees` (protected) creates an Employee. Body: `{"username","password"}`. Returns `201 {"id","username"}`. The password is never returned. A taken Username returns `409`. The check ignores letter case. Missing or non-string fields, or a password shorter than 10 or longer than 128 characters, return `400`. There are no other password rules. The command-line tool applies the same rules.
- `POST /products` (protected) creates a Product. Body: `{"name","article","unit"}`. Returns `201 {"id","name","article","unit","stockLevel"}`. A new Product has `stockLevel` `0`. Name, Article and Unit of measure (`unit`) are trimmed and must not be empty. A name or Article longer than 200 characters, or a Unit of measure longer than 20 characters, returns `400`. Missing or non-string fields return `400`. The Article is stored and returned in lower-case form. An Article that is already used returns `409`. The check ignores letter case.
- `GET /products` (protected) returns an array of all Products, each as `{"id","name","article","unit","stockLevel"}`, sorted by name (letter case ignored). Products with `stockLevel` `0` stay in the list. There is no paging, search or filter. With no Products the answer is `[]`. `stockLevel` is Receipts minus Write-offs.
- `GET /products/:id` (protected) returns `{"id","name","article","unit","stockLevel"}`. An unknown id returns `404`. There is no route to delete a Product.
- `PATCH /products/:id` (protected) changes a Product. Body: `{"name"?,"unit"?}` with at least one of them. Returns `200 {"id","name","article","unit","stockLevel"}`. The name follows the same rules as at creation and can change at any time. A new Unit of measure follows the same rules as at creation, but it is accepted only while the Product has no Movement. After the first Movement, a body with `unit` returns `409` and nothing changes, even if `name` is valid and even if `unit` equals the current one. A body with an `article` returns `400`: the Article never changes. A body that is not a JSON object, has neither `name` nor `unit`, or has a field of the wrong type returns `400`. Other fields are ignored. An unknown Product returns `404`.
- `POST /products/:id/receipts` (protected) records a Receipt. Body: `{"quantity","note"?}`. Returns `201 {"id","type":"receipt","quantity","note","recordedAt","recorder":{"id","username"}}`. The Recorder is the logged-in Employee. A Recorder in the body is ignored. An unknown Product returns `404`. Movements cannot be edited or deleted: there is no such route.
- `POST /products/:id/write-offs` (protected) records a Write-off. It takes the same body, follows the same input rules and returns the same Movement as a Receipt, with `"type":"write-off"`. A Write-off larger than the Stock level returns `409 {"error","stockLevel"}`, where `stockLevel` is the current Stock level, and records nothing. A Write-off equal to the whole Stock level is accepted and the Stock level becomes `0`. The check and the insert run in one SQLite transaction, so Write-offs sent at the same time never take the Stock level below zero. A wrong Receipt is fixed by a Write-off with a note.
- `GET /products/:id/movements` (protected) returns the Movement history of one Product, newest first: `{"items":[{"id","type","quantity","note","recordedAt","recorder":{"id","username"}}],"total","limit","offset"}`. `type` is `receipt` or `write-off`. `total` is the number of all Movements of the Product, so the number of pages is `total / limit` rounded up. Query parameters: `limit` (whole number from `1` to `200`, default `50`) and `offset` (whole number from `0`, default `0`). Any other `limit` or `offset`, including a `limit` above `200`, returns `400`. A Product with no Movement returns `{"items":[],"total":0,...}`. An unknown Product returns `404`. Only the Movements of that Product appear. There is no route that lists the Movements of all Products.

  Quantity rules: a JSON number greater than zero with at most 3 decimal places (`2.5` is fine, `0.0001` is not). Anything else returns `400`. It is stored as an integer count of thousandths and returned as the same number. `note` is optional text of at most 200 characters, longer returns `400`. `stockLevel` of a Product is computed from its Movements and is never stored.

Protected endpoints need the header `Authorization: Bearer <token>`. A missing, malformed, unknown or expired token returns `401`. A new route is protected by default. To make it public, set `config: { public: true }` on the route. A test lists the public routes.

A Session ends when it is idle too long or too old. Every valid request counts as activity and keeps the Session alive, but it never lives past the absolute limit. The `expiresAt` value from login shows the first deadline (the shorter of the two limits). Expired Sessions are deleted at login.

## Layout

- `src/app.ts`: builds the Fastify app (used by tests).
- `src/server.ts`: reads config and starts the server.
- `src/config.ts`: reads environment variables.
- `src/db/`: database connection and schema.
- `src/routes/`: route handlers.
- `src/auth/`: password hashing, Sessions and the default-closed request hook.
- `src/employees.ts`: the shared function that creates an Employee.
- `src/products.ts`: the rules for creating, reading, listing and updating Products.
- `src/movements.ts`: the rules for recording Movements and converting quantities.
- `src/create-employee.ts`: command-line tool behind `npm run create-employee`.
- `drizzle/`: SQL migrations.
- `tests/`: tests.

See `docs/adr/0001-tech-stack.md` for the stack decisions.
