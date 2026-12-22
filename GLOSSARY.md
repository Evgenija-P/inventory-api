# Inventory API

Stock-keeping API for a small shop. Warehouse staff use it to manage stock.

## Language

**Employee**:
A warehouse worker who has an account and can use the API after logging in. All Employees have the same rights.
_Avoid_: User, worker, staff member, account

**Username**:
The unique name an Employee logs in with. Matching ignores letter case.
_Avoid_: Login, email

**Session**:
The period during which an Employee is logged in, started by a successful login and ended by logout or expiry.
_Avoid_: Login state, token (the token is only the secret that proves a Session)

**Product**:
A kind of goods the shop keeps in stock. It has a name, an Article and a Unit of measure. A Product is never deleted.
_Avoid_: Item, good, SKU

**Article**:
The unique code that identifies a Product. Matching ignores letter case. It never changes after the Product is created.
_Avoid_: SKU, code, product number

**Unit of measure**:
The unit in which a Product is counted, for example "pcs", "kg" or "m". It is free text and can change only while the Product has no Movement. Quantities may be fractional, to 3 decimal places.
_Avoid_: Unit, UoM, measure

**Receipt**:
A Movement that adds a quantity of a Product to the warehouse.
_Avoid_: Stock in, intake, arrival

**Write-off**:
A Movement that removes a quantity of a Product from the warehouse. It cannot take the Stock level below zero.
_Avoid_: Stock out, issue, withdrawal

**Movement**:
A Receipt or a Write-off of one Product. A Movement is a permanent record: it is never edited or deleted. A mistake is fixed by recording an opposite Movement. It shows its recorder and may carry a short note.
_Avoid_: Transaction, operation, entry

**Recorder**:
The Employee who recorded a Movement.
_Avoid_: Author, creator, user

**Stock level**:
The quantity of a Product now in the warehouse: all its Receipts minus all its Write-offs. It is never negative. A Product with no Movement has Stock level zero.
_Avoid_: Balance, remainder, quantity on hand

**Movement history**:
All Movements of one Product, in the order they were recorded.
_Avoid_: Log, audit trail, ledger
