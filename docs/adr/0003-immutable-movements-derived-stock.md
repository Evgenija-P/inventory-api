# 0003. Immutable Movements and a derived Stock level

Status: accepted

Movements (Receipts and Write-offs) are append-only. They are never edited or deleted. A mistake is fixed by recording an opposite Movement, with a note. The Stock level of a Product is not stored. It is always computed as the sum of its Receipts minus the sum of its Write-offs.

A Write-off checks the Stock level and inserts its row in one SQLite transaction. This keeps the Stock level from going below zero, even when two Write-offs arrive at the same time.

Quantities are stored as integers in thousandths, so fractional quantities have no rounding errors.

## Considered options

- **Editable or deletable Movements.** Simple to use, but the history becomes unreliable and nobody can tell who changed what.
- **A stored balance column on Product.** Faster to read, but it is a second source of truth that can drift from the Movements.

## Consequences

- The Movement history is a trustworthy record of who did what and when.
- Reading a Stock level sums Movements. This is acceptable for one small shop on SQLite. If it becomes slow, add an index first, and a cached balance only after that.
- Fixing a mistake adds two Movements to the history instead of one, which is intended.
- The rule "Stock level is never negative" lives in code inside the transaction. A CHECK constraint cannot sum rows. The database still has CHECKs on `quantity > 0` and on the Movement type.
