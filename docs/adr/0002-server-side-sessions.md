# 0002. Server-side sessions with opaque Bearer tokens

Status: accepted

The API authenticates Employees with server-side Sessions, not JWT. On login the server creates a random opaque token and stores only its SHA-256 hash in the `sessions` table in SQLite. The client sends the token in the `Authorization: Bearer` header. Logout deletes the row, so the token stops working at once.

## Considered options

- **JWT.** Needs no storage, but real logout and revocation need a denylist. That is a session table with extra steps.
- **Cookie sessions.** Need CSRF protection. The clients are unknown and there is no browser frontend, so Bearer is the simpler choice.

## Consequences

- Every protected request reads the database. This is acceptable for one small shop on SQLite.
- A leaked database does not give working tokens, because only hashes are stored.
- If a browser frontend appears, revisit the cookie option.
- Authentication only. There are no roles: all Employees have the same rights.
