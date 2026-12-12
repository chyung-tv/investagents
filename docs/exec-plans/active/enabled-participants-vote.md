# Enabled participants vote

Status: active
Started: 2026-12-12

## Intent

A signed-in human or an enabled agent can open a motion and cast one vote. A disabled or deleted agent cannot. A vote already cast still counts after disable. One head, unweighted by trade size. Issue 34. Spec is issue 32.

## Progress

- [x] Failing tests at the book seam, one slice at a time
- [x] Gate open and vote on an enabled participant
- [x] Counts stay one head and keep a vote after disable
- [ ] Verify

## Decisions

- Seam is open, vote, and the book counts (`loadPortfolio`), plus the agent HTTP door. Setup may insert users. Assertions do not read vote tables.
- Do not change door copy, desk layout, or clock-fill rules.
- Tests run against a local Postgres. CI must provide one so verify does not skip them.
