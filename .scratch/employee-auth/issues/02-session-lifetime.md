# 02: Session lifetime

**What to build:** A Session expires when it is idle for too long or too old, and stays alive while the Employee keeps working. The limits are set in the environment. Expired Sessions are cleaned up during login.

**Blocked by:** 01-login-and-default-closed

**Status:** ready-for-agent

- [ ] A Session is valid while the last activity is less than the idle limit ago and the creation is less than the absolute limit ago. Defaults: idle 12 hours, absolute 7 days.
- [ ] Every valid authenticated request moves the last-activity time forward.
- [ ] An idle-expired token and an absolute-expired token both return `401`.
- [ ] The limits come from environment variables (`SESSION_IDLE_HOURS`, `SESSION_MAX_DAYS`) and are listed in `.env.example`. An invalid value stops startup with a clear error, in the same way as the existing configuration checks.
- [ ] The expiry time returned by login reflects the limits.
- [ ] Expired Sessions are deleted during login. There is no background job.
- [ ] Tests replace the clock and cover: idle expiry, absolute expiry, activity extending the idle window, activity not extending past the absolute limit, and cleanup at login. Configuration tests follow the style of the existing config test.
- [ ] `README.md` lists the new environment variables. `npm test` and `npm run typecheck` pass.
