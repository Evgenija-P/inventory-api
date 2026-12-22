# 02: Record a Receipt

**What to build:** An Employee can record a Receipt of a Product, and the Stock level of that Product goes up. The Movement shows its Recorder. This ticket adds the Movement storage that later tickets use. It follows `spec.md` and ADR 0003.

**Blocked by:** 01-create-product

**Status:** ready-for-agent

- [ ] `POST /products/:id/receipts` takes a quantity and an optional note. A valid request returns `201` with the Movement: id, type `receipt`, quantity, note, recording time, and the Recorder (Employee id and Username).
- [ ] The Recorder is the logged-in Employee. A Recorder sent in the body is ignored.
- [ ] A quantity must be a number greater than zero with at most 3 decimal places. Anything else returns `400`. A note longer than 200 characters returns `400`.
- [ ] A fractional quantity such as `2.5` is accepted and returned unchanged. Quantities are stored as integers in thousandths and converted at the API border only.
- [ ] An unknown Product returns `404`. A request without a valid Session returns `401`. The route is not public.
- [ ] After a Receipt, `GET /products/:id` shows the Stock level as the sum of the Receipts. The Stock level is not stored, it is computed from the Movements.
- [ ] A new migration adds the Movements storage with a Product reference, an Employee reference, a type, a quantity and a note. The database has CHECK constraints for quantity greater than zero and for the allowed types.
- [ ] There is no route to edit or delete a Movement.
- [ ] Tests use the single seam from the spec.
- [ ] `README.md` documents the endpoint and the quantity rules. `npm test` and `npm run typecheck` pass.
