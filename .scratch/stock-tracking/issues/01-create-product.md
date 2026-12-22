# 01: Create Product

**What to build:** An Employee can create a Product and read it back. A new Product has Stock level zero. This ticket adds the Product storage and the first stock endpoints. It follows `spec.md` and ADR 0003.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] `POST /products` takes a name, an Article and a Unit of measure. A valid request returns `201` with the Product (id, name, Article, Unit of measure) and Stock level `0`.
- [ ] Name, Article and Unit of measure are trimmed and must not be empty. A Unit of measure longer than 20 characters returns `400`. Missing or non-string fields return `400`.
- [ ] An Article that is already used returns `409`. The check ignores letter case.
- [ ] `GET /products/:id` returns the Product with its Stock level. An unknown id returns `404`.
- [ ] Both routes return `401` without a valid Session. Neither is in the public route list.
- [ ] There is no route to delete a Product.
- [ ] A new migration adds the Products storage. The Article is stored in normalized lower-case form with a unique constraint.
- [ ] Tests use the single seam from the spec (`inject()` over an in-memory database with real migrations).
- [ ] `README.md` documents the two endpoints and the input rules. `npm test` and `npm run typecheck` pass.
