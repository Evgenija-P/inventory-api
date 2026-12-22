# 03: Logout

**What to build:** An Employee can log out. The token stops working at once. Other Sessions of the same Employee keep working.

**Blocked by:** 01-login-and-default-closed

**Status:** ready-for-agent

- [ ] `POST /auth/logout` is protected. It ends the current Session and returns `204`.
- [ ] After logout, the same token returns `401` on every protected endpoint, including a second logout call.
- [ ] A second Session of the same Employee, created by another login, still works after the first one logs out.
- [ ] A request without a valid token returns `401`.
- [ ] Tests use the single seam from the spec (`inject()` over an in-memory database).
- [ ] `README.md` documents the endpoint. `npm test` and `npm run typecheck` pass.
