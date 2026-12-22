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
