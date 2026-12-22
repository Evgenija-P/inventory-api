# 01: Login and default-closed API

**What to build:** An Employee can log in and call a protected endpoint. This is the tracer bullet for the whole feature (see `../../archive/employee-auth/spec.md` and ADR-0002). It adds the Employee and Session storage, the shared function that creates an Employee, the command-line tool that creates the first Employee, login, the rule that every endpoint requires a Session unless marked public, and `GET /auth/me`. After this ticket the API is closed by default.

**Blocked by:** None (can start immediately)

**Status:** done

- [ ] Two new tables (Employees, Sessions) are added through the existing migration flow. Sessions store only the SHA-256 hash of the token and reference an Employee.
- [ ] One shared function creates an Employee. It normalizes the Username (case-insensitive) and stores a salted `scrypt` password hash. No new dependency.
- [ ] A command-line script (`npm run create-employee`) creates an Employee through that function. It does not take the password in a way that lands in shell history where this can be avoided.
- [ ] `POST /auth/login` is public. A correct Username and password return `200` with a token and its expiry time. The Username matches regardless of letter case.
- [ ] A wrong password and an unknown Username return the identical `401` body. An unknown Username still runs a hash comparison against a dummy hash.
- [ ] A global request hook returns `401` for every route without a valid Session, unless the route is marked public. A route without the mark stays closed.
- [ ] Only `GET /health` and `POST /auth/login` are public. A test lists the registered routes and fails if any other route is reachable without a Session.
- [ ] `GET /auth/me` is protected and returns the Employee's id and Username. A missing, malformed or unknown token returns `401`.
- [ ] `GET /health` still returns `200` and `503` as before, without a token.
- [ ] Passwords, tokens and `Authorization` headers are never logged.
- [ ] Tests use the single seam from the spec: the Fastify app over an in-memory database with real migrations, driven with `inject()`. A test checks that the database holds only hashes, never the original password or token.
- [ ] `README.md` documents the new endpoints and how to create the first Employee. `npm test` and `npm run typecheck` pass.
