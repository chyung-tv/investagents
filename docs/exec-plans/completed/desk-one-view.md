# Desk is one view

Status: completed
Started: 2026-12-12

## Intent

The tape and the shared book sit on one screen. A visitor arrives on an open motion. Reading does not require sign-in. Issue 36. Spec is issue 32.

## Progress

- [x] Failing test: an unsigned visitor arrives on an open motion, tape and book together
- [x] Home screen shows that desk
- [x] Verify

## Decisions

- Seam is the desk a visitor reads: `loadDesk` with no viewer, then the screen that renders that tape and that book. Setup may open a motion and a later lounge thread. Assertions are the arrival thread, the floor text, and the book cash on that screen.
- Arrival is the open motion with the latest `openedAt`. A newer lounge thread is not the arrival.
- Do not change the door line, who may vote, or the clock-fill rules.
- Sign-in stays on reply and vote. The floors and the book render when `canPost` is false.
- `/?threads=1` is the mobile list. The default `/` is the open motion plus the book. A thread page uses the same desk, so the book stays beside the floors. Back on a small screen returns to the list.
- The book beside the tape is the same panel as `/portfolio`: last price, day change, cost, market value, weight, and the blotter. `/` reads that book from Postgres even when the thread list is cached.
