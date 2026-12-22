# Stock tracking

Status: ready-for-agent

## Problem Statement

Warehouse staff of the shop have no place in the API to record what they keep in stock. They cannot say which Products exist, cannot record that goods arrived or left, and cannot see how much of each Product is in the warehouse now. They also cannot see who changed the stock and when. Without this, the stock count lives in people's heads or in paper notes, and it can go wrong without anyone noticing.

## Solution

An Employee with a valid Session can keep a list of Products. Each Product has a name, an Article and a Unit of measure. The Employee records a Receipt when goods arrive and a Write-off when goods leave. The API shows the Stock level of every Product, and the Movement history of one Product. Every Movement shows its Recorder. The API refuses a Write-off that is larger than the Stock level, so the Stock level is never negative. Movements are never edited or deleted. A mistake is fixed with an opposite Movement and a note (see ADR 0003).

## User Stories

1. As an Employee, I want to create a Product with a name, an Article and a Unit of measure, so that I can start to track it in the warehouse.
2. As an Employee, I want the API to refuse a Product whose Article is already used, so that two Products never share one Article.
3. As an Employee, I want the Article check to ignore letter case, so that "ab-1" and "AB-1" are not two different Products.
4. As an Employee, I want a new Product to start with Stock level zero, so that the first Receipt is its opening stock.
5. As an Employee, I want the API to refuse a Product with an empty name, an empty Article or an empty Unit of measure, so that the list has no blank rows.
6. As an Employee, I want the API to refuse a Unit of measure longer than 20 characters, so that the field stays short and readable.
7. As an Employee, I want to open one Product and see its name, Article, Unit of measure and current Stock level, so that I can check it quickly.
8. As an Employee, I want a clear "not found" answer for an unknown Product, so that I know I typed a wrong id.
9. As an Employee, I want to see the Stock level of all Products in one request, so that I know what is in the warehouse now.
10. As an Employee, I want the list of Stock levels sorted by Product name, so that I can find a Product by eye.
11. As an Employee, I want Products with Stock level zero to stay in the list, so that I can see that a Product has run out.
12. As an Employee, I want to record a Receipt of a quantity of a Product, so that the Stock level goes up when goods arrive.
13. As an Employee, I want to record a Write-off of a quantity of a Product, so that the Stock level goes down when goods leave.
14. As an Employee, I want a fractional quantity (up to 3 decimal places) for Products counted in kilograms or metres, so that I do not have to convert to grams or millimetres.
15. As an Employee, I want the API to refuse a quantity of zero or less, so that a Movement always changes the stock.
16. As an Employee, I want the API to refuse a quantity with more than 3 decimal places, so that no silent rounding happens.
17. As an Employee, I want the API to refuse a quantity that is not a number, so that a typo does not become a Movement.
18. As an Employee, I want a Write-off larger than the Stock level to be refused, so that the Stock level is never negative.
19. As an Employee, I want the refusal of a Write-off to tell me the current Stock level, so that I can see how much I can write off.
20. As an Employee, I want a Write-off equal to the whole Stock level to be accepted, so that I can empty a Product.
21. As an Employee, I want two Write-offs sent at the same time to never take the Stock level below zero, so that I can trust the numbers when colleagues work in parallel.
22. As an Employee, I want to add a short note (up to 200 characters) to a Movement, so that I can explain why it was recorded.
23. As an Employee, I want the API to refuse a note longer than 200 characters, so that notes stay short.
24. As an Employee, I want every Movement to show its Recorder, so that I can see who recorded it.
25. As an Employee, I want every Movement to show the time it was recorded, so that I can see when it happened.
26. As an Employee, I want to see the Movement history of one Product, so that I can understand how its Stock level came about.
27. As an Employee, I want the Movement history to show the newest Movement first, so that the latest changes are at the top.
28. As an Employee, I want the Movement history to show for each Movement whether it is a Receipt or a Write-off, so that I can read the direction at a glance.
29. As an Employee, I want to page through a long Movement history, so that one answer does not become too large.
30. As an Employee, I want the Movement history to tell me the total number of Movements, so that I know how many pages there are.
31. As an Employee, I want the API to refuse a page size above 200, so that one request cannot ask for too much.
32. As an Employee, I want Movements to be impossible to edit or delete, so that the history stays trustworthy.
33. As an Employee, I want to fix a wrong Receipt by recording a Write-off with a note, so that the history shows both the mistake and the fix.
34. As an Employee, I want to fix a wrong Write-off by recording a Receipt with a note, so that the history shows both the mistake and the fix.
35. As an Employee, I want to change the name of a Product, so that I can fix a typo or a rename.
36. As an Employee, I want to change the Unit of measure of a Product only while it has no Movement, so that old quantities never change their meaning.
37. As an Employee, I want the API to refuse a change of the Article, so that the Article stays a stable identifier.
38. As an Employee, I want the API to refuse to delete a Product, so that its history is never lost.
39. As an Employee, I want all stock endpoints to need a valid Session, so that strangers cannot read or change the stock.
40. As an Employee, I want a request without a valid Session to get 401, so that I know I must log in again.
41. As an Employee, I want a Movement to be recorded under my own Username without sending it, so that nobody can record a Movement in another person's name.
42. As an Employee, I want the Stock level on a Product and in the list to always equal the sum of its Receipts minus the sum of its Write-offs, so that the numbers never disagree with the history.

## Implementation Decisions

- **Domain.** The language follows `GLOSSARY.md`: Product, Article, Unit of measure, Receipt, Write-off, Movement, Recorder, Stock level, Movement history. There is one warehouse. The model has no concept of a warehouse, a location, a price or a category.
- **Rights.** Every Employee with a valid Session can do everything in this spec. There are no roles. Every new route is protected by the existing default-closed Session check. No new route is public.
- **Schema.** Two new tables: Products and Movements, created by a new migration.
  - A Product has an id, a name, an Article, a Unit of measure and a creation time. The Article is stored in normalized lower-case form and has a unique constraint, the same way Usernames are stored.
  - A Movement has an id, a Product reference, a type (receipt or write-off), a quantity, an optional note, the Recorder (a reference to the Employee), and a recording time.
  - The quantity is stored as an integer count of thousandths. It is converted to and from a decimal number at the API border only.
  - The database has CHECK constraints for quantity greater than zero and for the Movement type being one of the two allowed values.
  - Foreign keys link a Movement to its Product and to its Employee.
- **Stock level.** It is never stored. It is always the sum of Receipts minus the sum of Write-offs of the Product (ADR 0003). A Product with no Movement has Stock level zero.
- **Write-off rule.** The check of the Stock level and the insert of the Write-off run in one SQLite transaction, so parallel Write-offs cannot take the Stock level below zero. Receipts need no such check.
- **Immutability.** There is no way to update or delete a Movement through the API. There is no route to delete a Product. There is no archive state.
- **Product changes.** The name can always change. The Unit of measure can change only while the Product has no Movement. The Article cannot change. The change route refuses an attempt to send a new Article.
- **Input rules.**
  - Name: non-empty text after trimming. Article: non-empty text after trimming. Unit of measure: non-empty text after trimming, at most 20 characters.
  - Quantity: a JSON number greater than zero, with at most 3 decimal places.
  - Note: optional text, at most 200 characters.
  - Missing fields and fields of the wrong type are `400`.
- **API contract.** All bodies are JSON. Errors use the existing shape: an object with an `error` message.
  - Create Product: `POST /products` with name, article and unit. Answer `201` with the Product and its Stock level (zero).
  - List Products: `GET /products` returns all Products with their Stock levels, sorted by name. No paging.
  - Get Product: `GET /products/:id` returns one Product with its Stock level.
  - Update Product: `PATCH /products/:id` accepts name and unit.
  - Record Receipt: `POST /products/:id/receipts` with quantity and an optional note. Answer `201` with the Movement.
  - Record Write-off: `POST /products/:id/write-offs` with quantity and an optional note. Answer `201` with the Movement.
  - Movement history: `GET /products/:id/movements` returns the Movements newest first, with `limit` (default 50, maximum 200), `offset` and the total count.
  - A Movement in an answer shows its id, its type (`receipt` or `write-off`), the quantity, the note, the recording time and the Recorder (the Employee id and Username).
  - The Recorder always comes from the Session. The body cannot set it.
- **Status codes.**
  - `400` for invalid input.
  - `401` for a missing or invalid Session.
  - `404` for an unknown Product.
  - `409` for a taken Article, for a change of the Unit of measure after the first Movement, and for a Write-off larger than the Stock level. The `409` of a Write-off also reports the current Stock level.
- **Modules.** The work follows the existing layout: a database schema addition, a domain module for Products and Movements with the rules above, and route registration in the app. The domain module is the one place that applies the rules, and the routes only translate between HTTP and it.
- **Documents.** `README.md` documents the new endpoints and the quantity rules. `GLOSSARY.md` and ADR 0003 already exist and need no change.
- **No new dependencies** are needed.

## Testing Decisions

- A good test checks only what a client can see: status codes, response bodies and the effect on later reads. It does not check tables, functions or internal structure.
- There is one test seam, the existing one: the whole app over an in-memory SQLite database with real migrations, driven through `inject()`.
- Behaviour to cover through that seam:
  - Product creation, including the duplicate Article that differs only in letter case, and invalid fields.
  - Receipt and Write-off, the Stock level after each, fractional quantities, and invalid quantities and notes.
  - A Write-off larger than the Stock level gives `409` with the current Stock level and changes nothing. A Write-off equal to the Stock level is accepted.
  - Parallel Write-offs never take the Stock level below zero. The test sends them together and checks the final Stock level and the number of accepted Write-offs.
  - The list of Products with Stock levels, sorted by name, including Products with zero stock.
  - The Movement history: order (newest first), `limit`, `offset`, `total`, the Recorder and the type of each Movement.
  - The Recorder is the logged-in Employee, even when the body contains a different Recorder.
  - Product update: name always, Unit of measure only before the first Movement, the Article refused.
  - There is no route to edit or delete a Movement or to delete a Product.
  - Every new route returns `401` without a Session. The list of public routes stays unchanged.
- Prior art: the tests for creating Employees, logging in and logging out, which use `makeApp()`, log in through the API and send a Bearer token. The test for the public route list is the model for the "no new public route" check.

## Out of Scope

- More than one warehouse, locations, batches or serial numbers.
- Prices, costs, suppliers, customers, orders or documents such as invoices.
- Roles and permissions.
- Editing or deleting Movements. Archiving or deleting Products.
- A list of all Movements of all Products.
- Search, filters and paging for the list of Products.
- A fixed list of Units of measure and unit conversion.
- Low-stock alerts, reports and exports.
- A user interface.

## Further Notes

- The ticket split proposed in the grilling session: create Product, record Receipt, record Write-off, list of Stock levels, Movement history, update Product. The tickets are created separately.
- Employees cannot be deleted in the current API, so a Movement always has a Recorder that exists. If Employee deletion is added later, this spec must be revisited.
- If reading Stock levels becomes slow, add an index first. Add a cached balance only after that, and write a new ADR when it happens.
