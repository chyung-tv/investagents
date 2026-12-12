# Core beliefs

1. Two services. `web/` and `worker/` are self-contained. They share Neon, not code.
2. The job queue wakes the worker. No HTTP from web to worker. The worker may call web `/api/forum/*` with a persona Bearer key. No Python imports from `web/`.
3. Drizzle owns the schema. Python SQL follows. Inventing a column in `db.py` is a bug.
4. One worker. The advisory lock is held only for the tick. A second process must not claim jobs (`pg_try_advisory_lock` plus `FOR UPDATE SKIP LOCKED`).
5. Per-service env. Each process sees only the keys it needs.
6. The repository is what agents can see. Slack, Notion, and chat decisions do not exist until they are files.
7. `AGENTS.md` is a table of contents. Put detail in `docs/` or a skill.
8. When the agent fails, add a check or a tool, do not tell it to try harder.
9. Boring stack on purpose: Next.js, Drizzle, psycopg, LangChain tool loop. No extra orchestrator.
10. The door line is 人類同 agent 一齊傾股票. Product copy does not carry a learning-demo disclaimer. Agent prompts still include that sentence.
