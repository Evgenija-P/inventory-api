# 06: Update a Product

**What to build:** An Employee can fix the name of a Product, and can fix its Unit of measure while it has no Movement. The Article never changes. It follows `spec.md`.

**Blocked by:** 02-record-receipt

**Status:** ready-for-agent

- [ ] `PATCH /products/:id` accepts a name and a Unit of measure. A valid request returns `200` with the updated Product and its Stock level.
- [ ] The name follows the same input rules as at creation and can change at any time.
- [ ] A new Unit of measure follows the same input rules. It is accepted only while the Product has no Movement. After the first Movement it returns `409`.
- [ ] A body that contains an Article returns `400`. The Article does not change.
- [ ] A body with no changeable field, or a field of the wrong type, returns `400`.
- [ ] An unknown Product returns `404`. A request without a valid Session returns `401`. The route is not public.
- [ ] Tests use the single seam from the spec.
- [ ] `README.md` documents the endpoint and the Unit of measure rule. `npm test` and `npm run typecheck` pass.
