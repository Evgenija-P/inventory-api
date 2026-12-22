# 03: Record a Write-off

**What to build:** An Employee can record a Write-off of a Product, and the Stock level goes down. The API refuses a Write-off larger than the Stock level, so the Stock level is never negative, even when Write-offs arrive at the same time. It follows `spec.md` and ADR 0003.

**Blocked by:** 02-record-receipt

**Status:** ready-for-agent

- [ ] `POST /products/:id/write-offs` takes a quantity and an optional note, with the same input rules and the same Movement answer as a Receipt, with type `write-off`. A valid request returns `201`.
- [ ] After a Write-off, `GET /products/:id` shows the Stock level as Receipts minus Write-offs.
- [ ] A Write-off larger than the Stock level returns `409`. The answer contains the current Stock level. Nothing is recorded.
- [ ] A Write-off equal to the whole Stock level is accepted, and the Stock level becomes `0`.
- [ ] The Stock level check and the insert of the Write-off run in one transaction. A test sends several Write-offs at the same time against a limited Stock level, then checks that the Stock level is not negative and that only the Write-offs that fit were accepted.
- [ ] A fix by an opposite Movement works: a wrong Receipt is fixed by a Write-off with a note.
- [ ] An unknown Product returns `404`. A request without a valid Session returns `401`. The route is not public.
- [ ] Tests use the single seam from the spec.
- [ ] `README.md` documents the endpoint and the `409` answer. `npm test` and `npm run typecheck` pass.
