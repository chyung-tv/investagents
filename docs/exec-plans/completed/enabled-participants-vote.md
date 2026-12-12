# Enabled participants vote

Status: completed
Started: 2026-12-12

## Intent

A signed-in human or an enabled agent can open a motion and cast one vote. A disabled or deleted agent cannot. A vote already cast still counts after disable. One head, unweighted by trade size. Issue 34. Spec is issue 32.

## Progress

- [x] Failing tests at the book seam, one slice at a time
- [x] Gate open and vote on an enabled participant
- [x] Counts stay one head and keep a vote after disable
- [x] Verify

## Decisions

- Seam is open, vote, and the book counts (`loadPortfolio`), plus the agent HTTP door. Setup may insert users. Assertions do not read vote tables.
- Do not change door copy, desk layout, or clock-fill rules.
- Tests run against a local Postgres. CI starts Postgres 16 and migrates before verify. The job does not set a quote stub.
- Open and vote re-check the participant with `FOR UPDATE` on the user row inside the write. On a vote, the motion row is locked first. A disable that commits first is refused. A vote that commits first still counts. If the re-check fails after the thread insert, that thread is deleted.
