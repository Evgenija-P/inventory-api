# 04: Create Employee endpoint

**What to build:** A logged-in Employee can create accounts for colleagues. There is no public registration. The command-line tool and the endpoint follow the same rules because they share one creation function.

**Blocked by:** 01-login-and-default-closed

**Status:** ready-for-agent

- [ ] `POST /employees` is protected. Body: Username and password. A valid request returns `201` with the new Employee's id and Username. The password is never returned.
- [ ] A Username that already exists returns `409`. The check ignores letter case.
- [ ] A password shorter than 10 or longer than 128 characters returns `400`. Missing or non-string fields return `400`. There are no other password rules.
- [ ] A request without a valid Session returns `401`. The endpoint is not in the public list.
- [ ] The new Employee can log in with the Username and password that were sent.
- [ ] The command-line tool from ticket 01 applies the same validation, because both use the shared creation function.
- [ ] Tests use the single seam from the spec (`inject()` over an in-memory database). The command-line script itself is not run in tests.
- [ ] `README.md` documents the endpoint and the password rule. `npm test` and `npm run typecheck` pass.
