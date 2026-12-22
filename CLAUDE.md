## Agent skills

### Issue tracker

Issues and specs are local markdown files under `.scratch/`. See `docs/agents/issue-tracker.md`.

### Triage labels

Default five-role vocabulary (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

## Running tests

- Run `npm test` and `npm run typecheck` in PowerShell. In Git Bash, first `cd` into the project with an upper-case drive letter (`cd "C:/Users/..."`). With a lower-case drive letter (`c:\...`) Vitest fails with "failed to find the current suite", because it loads two copies of itself.

## Ticket workflow

- Do not read specs of finished features: everything under `.scratch/archive/`. Read one only when the user names it.
- After implementing a ticket, it waits for the user's review. Do not mark it done on your own.
- Mark a ticket done only when the user says the review is passed.
- Then, first commit all uncommitted changes of the ticket.
- Markdown ticket: set `Status: done` in the file, commit that change, then push the commits.
- GitHub Issue: push the commits first, then close the issue.
- Write commit messages in English, in Conventional Commits format.
- In ticket commits, include the ticket number and name (for example `01-register`). For GitHub Issues, include the issue number.
