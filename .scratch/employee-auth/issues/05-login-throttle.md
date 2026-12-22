# 05: Login throttle

**What to build:** Repeated failed logins are slowed down, so passwords cannot be guessed quickly. A stranger cannot lock another Employee out.

**Blocked by:** 01-login-and-default-closed

**Status:** ready-for-agent

- [ ] After 10 failed login attempts within 15 minutes for the same pair of client address and Username, the next attempt returns `429` with a `Retry-After` header.
- [ ] A different Username from the same address, and the same Username from a different address, are not blocked.
- [ ] A successful login resets the counter for that pair.
- [ ] The counter is kept in memory and resets when the process restarts. No new dependency.
- [ ] The Username is normalized before counting, so a different letter case does not bypass the limit.
- [ ] While throttled, a correct password does not log in. The response gives no hint whether the Username exists.
- [ ] Tests replace the clock and use the single seam from the spec (`inject()` over an in-memory database). They cover: the eleventh attempt, window expiry, reset after success, and independence of other pairs.
- [ ] `README.md` documents the limit. `npm test` and `npm run typecheck` pass.
