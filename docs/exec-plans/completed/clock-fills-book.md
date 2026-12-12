# Clock fills the book

Status: completed
Started: 2026-12-12

## Intent

When a motion is due, reading the book fills it, or records no fill. Nobody confirms. A side above half wins. A side at 40% or more wins only when it is strictly ahead of the next side. Otherwise the result is hold and the book records no fill. Issue 35. Spec is issue 32.

## Progress

- [x] Failing test: a due majority fills the book on read
- [x] A side at 40% or more fills only when it is strictly ahead
- [x] Otherwise the result is hold and no fill
- [x] Verify

## Decisions

- Seam is the book (`loadPortfolio`) after a motion is due. Opening a motion is setup. Moving `close_at` into the past is the clock fixture, the same kind of setup as inserting a user. The test does not call a settle or confirm action.
- Assertions are the open or settled ballot, the position, and the ledger line on that book. They do not read vote tables.
- Do not change the door line, who may vote, or the desk layout.
- A missed ballot used to be stored as `hold_no_quorum`. The book now records `hold` and a no-fill line. Older rows still render the previous label.
