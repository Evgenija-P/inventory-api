Status: ready-for-agent

# Employee authentication

## Problem Statement

The API has no authentication. Anyone who can reach the server can call any endpoint. Warehouse staff need to log in, and every endpoint added later must be closed to anyone who has not logged in. Today there are no Employees, no Sessions and no way to log out.

## Solution

Employees log in with a Username and a password and receive a token. They send the token with every request. The server keeps a Session for each token, so logout takes effect at once. Only `GET /health` and login are public. Every other endpoint, including any added later, requires a valid Session unless it is deliberately marked public. Public registration does not exist: the first Employee is created from the command line, and logged-in Employees create the others. See ADR-0002 for the choice of server-side Sessions over JWT.

## User Stories

1. As an Employee, I want to log in with my Username and password, so that I can use the API.
2. As an Employee, I want my Username to match regardless of letter case, so that a capital letter typed by mistake does not lock me out.
3. As an Employee, I want to receive a token and its expiry time when I log in, so that my client knows how long it can use the token.
4. As an Employee, I want to send my token in the Authorization header, so that I do not send my password with every request.
5. As an Employee, I want a clear `401` answer when my token is missing, wrong or expired, so that my client knows it must log in again.
6. As an Employee, I want my Session to stay alive while I keep working, so that I am not logged out in the middle of a shift.
7. As an Employee, I want my Session to expire after 12 hours without requests, so that a forgotten device does not stay logged in.
8. As an Employee, I want my Session to end after 7 days even if I stay active, so that a stolen token cannot work forever.
9. As an Employee, I want to log out, so that my token stops working at once on a shared device.
10. As an Employee, I want logout to end only my current Session, so that my other devices stay logged in.
11. As an Employee, I want to check who I am logged in as, so that my client can confirm the token works.
12. As an Employee, I want to create accounts for new colleagues while logged in, so that the whole team can use the system.
13. As an Employee, I want a clear `409` answer when a Username is already taken, so that I can choose another one.
14. As an Employee, I want a clear `400` answer when a password is shorter than 10 or longer than 128 characters, so that I know the rule.
15. As the shop owner, I want the first Employee created from the command line, so that no one can register themselves from the network.
16. As the shop owner, I want no public registration endpoint, so that strangers cannot create accounts.
17. As the shop owner, I want every new endpoint to require login by default, so that a forgotten check does not expose data.
18. As the shop owner, I want a test that lists all public endpoints, so that making an endpoint public is a visible, reviewed change.
19. As the shop owner, I want passwords stored only as salted hashes, so that a leaked database does not reveal passwords.
20. As the shop owner, I want tokens stored only as hashes, so that a leaked database does not give working tokens.
21. As the shop owner, I want repeated failed logins to be slowed down, so that passwords cannot be guessed quickly.
22. As the shop owner, I want the same `401` answer for an unknown Username and a wrong password, so that attackers cannot find which Usernames exist.
23. As the shop owner, I want the same response time for unknown and known Usernames, so that timing does not reveal valid Usernames.
24. As the shop owner, I want the Session limits to be set in the environment, so that I can change them without changing code.
25. As a monitoring tool, I want `GET /health` to stay public, so that it can check the server without credentials.
26. As a developer, I want the command-line tool and `POST /employees` to share one creation path, so that both follow the same rules.
27. As a developer, I want expired Sessions removed during login, so that the table does not grow forever without a background job.

## Implementation Decisions

- Vocabulary follows `GLOSSARY.md`: **Employee**, **Username**, **Session**. All Employees have the same rights. There are no roles.
- **Employee** data: unique Username (case-insensitive), password hash with its salt, creation time. Usernames are stored and compared in one normalized form.
- **Session** data: SHA-256 hash of the token, owning Employee, creation time, last-activity time. The raw token is shown once, in the login response, and is never stored. Deleting an Employee's Sessions is not needed now.
- **Token**: random, opaque, generated with a cryptographically secure source. Sent as `Authorization: Bearer <token>`. No cookies, so no CSRF handling.
- **Session validity**: a Session is valid when the last activity is less than the idle limit ago and the creation is less than the absolute limit ago. Every valid authenticated request moves the last-activity time forward. Defaults: idle 12 hours, absolute 7 days. Both are configurable in the environment and listed in the example environment file. Invalid values stop startup with a clear error, like the existing configuration checks.
- **Password hashing**: `scrypt` from the Node.js standard library, a random salt for each password, comparison in constant time. No new dependency. Password length: 10 to 128 characters, no composition rules. Unknown Usernames still run a hash comparison against a dummy hash, so response time does not reveal them.
- **Login throttle**: in-memory counter per pair of client address and Username. After 10 failed attempts within 15 minutes the server answers `429` with a `Retry-After` header. A successful login resets the counter. The counter resets when the process restarts. This is acceptable for a single SQLite process. No account lock by Username alone, because it would let a stranger lock someone else out.
- **Default-closed rule**: one global request hook rejects any request without a valid Session with `401`, unless the route is explicitly marked public. A route that forgets the mark stays closed. Public routes: `GET /health` and `POST /auth/login`. The existing health route gets the public mark.
- **API contract**:
  - `POST /auth/login`, public. Body: Username and password. `200` with token and expiry time. `401` for bad credentials. `429` when throttled.
  - `POST /auth/logout`, protected. Ends the current Session. `204`.
  - `GET /auth/me`, protected. Returns the Employee's id and Username.
  - `POST /employees`, protected. Body: Username and password. `201` with id and Username. `409` for a taken Username. `400` for invalid input.
- **First Employee**: a command-line script creates an Employee from a Username and password. It reuses the same creation function as `POST /employees`. The password must not be passed in a way that lands in shell history or logs where this can be avoided.
- **Expired Session cleanup**: expired Sessions are deleted during login. There is no background job.
- **Schema change**: two new tables (Employees, Sessions) added through the existing migration flow. Sessions reference Employees with a foreign key.
- **Logging**: never log passwords, tokens or `Authorization` headers.
- **Documentation**: update `README.md` (endpoints, environment variables, how to create the first Employee). `GLOSSARY.md` and ADR-0002 already exist.

## Testing Decisions

- A good test checks external behavior only: status codes, response bodies and headers returned by the API. It does not check internal modules or table layout, except that tokens and passwords are not stored in plain form.
- There is one seam: the whole Fastify app built over an in-memory SQLite database that has the real migrations applied, driven with `inject()`. Prior art: the health test and the migrations test.
- The clock is replaced in tests, so idle and absolute expiry are tested without waiting.
- The command-line script is not run in tests. Its shared creation function is covered through `POST /employees`.
- Scenarios to cover:
  - Login succeeds, and the token works on a protected endpoint.
  - Username matching ignores letter case.
  - Wrong password and unknown Username give the identical `401` body.
  - Missing, malformed, wrong and expired tokens give `401`.
  - Idle expiry, absolute expiry, and activity extending the idle window.
  - Logout makes the token fail at once, and a second Session of the same Employee keeps working.
  - Duplicate Username gives `409`, including a different letter case.
  - Password shorter than 10 and longer than 128 characters give `400`.
  - The eleventh failed attempt gives `429` with `Retry-After`, a different Username is not blocked, and a successful login resets the counter.
  - The database holds a hash of the token and a hash of the password, never the originals.
  - The public-route test: only `GET /health` and `POST /auth/login` are reachable without a Session, and every other registered route returns `401`.
  - `GET /health` still returns `200` and `503` as before, without a token.

## Out of Scope

- Roles and permissions (authorization).
- Public registration, password reset, password change and email.
- "Log out everywhere" and listing or revoking other Sessions.
- Cookie-based Sessions, CSRF protection, CORS.
- HTTPS and TLS setup. The server binds to localhost by default, and TLS belongs to deployment.
- Persistent login throttling across restarts and multiple processes.
- Deleting or disabling Employees.

## Further Notes

- Suggested ticket order: (1) Employee and Session tables, `POST /employees` and the command-line script; (2) login and logout; (3) the default-closed hook, `GET /auth/me` and the public-route test; (4) the login throttle.
- If a browser frontend appears, revisit cookies and CORS. See ADR-0002.
