# 05: Movement history of a Product

**What to build:** An Employee can see the Movement history of one Product: what was recorded, in which direction, by whom and when. It follows `spec.md`.

**Blocked by:** 03-record-write-off

**Status:** ready-for-agent

- [ ] `GET /products/:id/movements` returns the Movements of the Product, newest first.
- [ ] Each Movement shows its id, type (`receipt` or `write-off`), quantity, note, recording time and Recorder (Employee id and Username).
- [ ] The answer has `limit` (default 50, maximum 200), `offset` and `total`. A `limit` above 200 or a negative `offset` returns `400`.
- [ ] A Product with no Movement returns an empty list and `total` `0`.
- [ ] An unknown Product returns `404`. A request without a valid Session returns `401`. The route is not public.
- [ ] Movements of other Products never appear in the history.
- [ ] There is no route to list the Movements of all Products.
- [ ] Tests use the single seam from the spec.
- [ ] `README.md` documents the endpoint and the paging. `npm test` and `npm run typecheck` pass.
