# 04: List of Stock levels

**What to build:** An Employee can see the current Stock level of all Products in one request. It follows `spec.md`.

**Blocked by:** 02-record-receipt

**Status:** ready-for-agent

- [ ] `GET /products` returns all Products, each with its Article, name, Unit of measure and Stock level, sorted by name.
- [ ] Products with Stock level zero stay in the list.
- [ ] The list has no paging.
- [ ] The Stock level of each Product equals its Receipts minus its Write-offs. If Write-offs are already available when this ticket is done, a test covers them. Otherwise the test uses Receipts only.
- [ ] A request without a valid Session returns `401`. The route is not public.
- [ ] Tests use the single seam from the spec.
- [ ] `README.md` documents the endpoint. `npm test` and `npm run typecheck` pass.
