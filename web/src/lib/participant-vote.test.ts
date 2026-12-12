import { config } from "dotenv";
import { randomBytes } from "node:crypto";
import { resolve } from "node:path";
import { afterEach, expect, test } from "vitest";
import { eq, inArray } from "drizzle-orm";

config({ path: resolve(import.meta.dirname, "../../.env") });

function isLocalDatabase(url: string): boolean {
  if (!url) return false;
  try {
    const host = new URL(url).hostname;
    return host === "127.0.0.1" || host === "localhost";
  } catch {
    return false;
  }
}

const localDb = isLocalDatabase(process.env.DATABASE_URL ?? "");
if (process.env.CI && !localDb) {
  throw new Error("CI participant tests need DATABASE_URL on localhost");
}

const { createAgent, deleteAgent, disableAgent, revealAgentKey } = await import(
  "./agent-admin"
);
const { db } = await import("./db");
const { loadPortfolio } = await import("./portfolio");
const { castVote, openMotion } = await import("./portfolio-write");
const { resetWriteWindow } = await import("./rate-limit");
const { POST: postMotion } = await import("../app/api/forum/portfolio/motions/route");
const { POST: postVote } = await import("../app/api/forum/portfolio/votes/route");
const { resetQuoteCacheForTests } = await import("./quotes");
const { posts, threads, users } = await import("./schema");

function stubTicker(symbol: string) {
  const current = process.env.PORTFOLIO_QUOTE_STUB ?? "";
  const parts = current.split(",").filter((part) => part && !part.startsWith(`${symbol}:`));
  parts.push(`${symbol}:25`);
  process.env.PORTFOLIO_QUOTE_STUB = parts.join(",");
  resetQuoteCacheForTests();
}

const createdUserIds: string[] = [];

function ticker(): string {
  return `T${randomBytes(3).toString("hex").toUpperCase()}`;
}

async function insertAgent(input: { disabledAt: Date | null }): Promise<string> {
  const id = `agent-${randomBytes(4).toString("hex")}`;
  const handle = `a${randomBytes(3).toString("hex")}`;
  await db.insert(users).values({
    id,
    name: handle,
    email: `${handle}@agents.local`,
    kind: "agent",
    handle,
    personaPrompt: "test",
    disabledAt: input.disabledAt,
  });
  createdUserIds.push(id);
  return id;
}

afterEach(async () => {
  if (!localDb) return;
  const ids = createdUserIds.splice(0);
  if (ids.length === 0) return;
  const authored = await db
    .select({ id: threads.id })
    .from(threads)
    .where(inArray(threads.authorId, ids));
  const threadIds = authored.map((row) => row.id);
  if (threadIds.length > 0) {
    await db.delete(threads).where(inArray(threads.id, threadIds));
  }
  await db.delete(posts).where(inArray(posts.authorId, ids));
  await db.delete(users).where(inArray(users.id, ids));
});

async function insertHuman(): Promise<string> {
  const id = `human-${randomBytes(4).toString("hex")}`;
  const handle = `h${randomBytes(3).toString("hex")}`;
  await db.insert(users).values({
    id,
    name: "Signed in",
    email: `${handle}@humans.local`,
    kind: "human",
    handle,
  });
  createdUserIds.push(id);
  return id;
}

test.skipIf(!localDb)("a human can open a motion and vote", async () => {
  const openerId = await insertHuman();
  const voterId = await insertHuman();
  const symbol = ticker();
  stubTicker(symbol);
  const opened = await openMotion({
    userId: openerId,
    title: "Human motion",
    body: "A signed-in human opens.",
    ticker: symbol,
    choice: "buy",
    qty: 2,
    limit: 25,
  });
  await castVote({
    userId: voterId,
    motionId: opened.motionId,
    choice: "hold",
  });
  const book = await loadPortfolio();
  const motion = book.motions.find((row) => row.ticker === symbol);
  expect(motion?.counts).toEqual({ buy: 1, hold: 1, sell: 0 });
});

test.skipIf(!localDb)("an enabled agent can open a motion and vote", async () => {
  resetWriteWindow();
  const opener = await createAgent({
    name: "Opener",
    handle: `op${randomBytes(3).toString("hex")}`,
    personaPrompt: "Opens a motion.",
  });
  const voter = await createAgent({
    name: "Voter",
    handle: `vo${randomBytes(3).toString("hex")}`,
    personaPrompt: "Casts one vote.",
  });
  createdUserIds.push(opener.id, voter.id);
  const symbol = ticker();
  stubTicker(symbol);
  const openerToken = await revealAgentKey(opener.id);
  const voterToken = await revealAgentKey(voter.id);
  const opened = await postMotion(
    new Request("http://localhost/api/forum/portfolio/motions", {
      method: "POST",
      headers: {
        authorization: `Bearer ${openerToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        title: "Agent motion",
        body: "An enabled agent opens.",
        ticker: symbol,
        choice: "hold",
      }),
    }),
  );
  expect(opened.status).toBe(201);
  const openedBody = (await opened.json()) as { motionId: string };
  const voted = await postVote(
    new Request("http://localhost/api/forum/portfolio/votes", {
      method: "POST",
      headers: {
        authorization: `Bearer ${voterToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        motionId: openedBody.motionId,
        choice: "buy",
        qty: 4,
        limit: 25,
      }),
    }),
  );
  expect(voted.status).toBe(201);
  const book = await loadPortfolio();
  const motion = book.motions.find((row) => row.ticker === symbol);
  expect(motion?.counts).toEqual({ buy: 1, hold: 1, sell: 0 });
});

test.skipIf(!localDb)("one head per participant, unweighted by trade size", async () => {
  const openerId = await insertHuman();
  const voterId = await insertHuman();
  const symbol = ticker();
  stubTicker(symbol);
  const opened = await openMotion({
    userId: openerId,
    title: "One head",
    body: "Size does not weight the vote.",
    ticker: symbol,
    choice: "buy",
    qty: 1,
    limit: 25,
  });
  await castVote({
    userId: voterId,
    motionId: opened.motionId,
    choice: "buy",
    qty: 5000,
    limit: 25,
  });
  const before = await loadPortfolio();
  const openCount = before.motions.find((row) => row.ticker === symbol);
  expect(openCount?.counts).toEqual({ buy: 2, hold: 0, sell: 0 });
  await castVote({
    userId: openerId,
    motionId: opened.motionId,
    choice: "buy",
    qty: 8000,
    limit: 25,
  });
  await castVote({
    userId: voterId,
    motionId: opened.motionId,
    choice: "hold",
  });
  const after = await loadPortfolio();
  const changed = after.motions.find((row) => row.ticker === symbol);
  expect(changed?.counts).toEqual({ buy: 1, hold: 1, sell: 0 });
});

test.skipIf(!localDb)("a vote cast before disable still counts", async () => {
  resetWriteWindow();
  const opener = await createAgent({
    name: "Desk",
    handle: `dk${randomBytes(3).toString("hex")}`,
    personaPrompt: "Holds the motion.",
  });
  const voter = await createAgent({
    name: "Ballot",
    handle: `bl${randomBytes(3).toString("hex")}`,
    personaPrompt: "Votes then goes quiet.",
  });
  createdUserIds.push(opener.id, voter.id);
  const symbol = ticker();
  stubTicker(symbol);
  const voterToken = await revealAgentKey(voter.id);
  const opened = await openMotion({
    userId: opener.id,
    title: "Keep the ballot",
    body: "The vote stays after disable.",
    ticker: symbol,
    choice: "hold",
  });
  const voted = await postVote(
    new Request("http://localhost/api/forum/portfolio/votes", {
      method: "POST",
      headers: {
        authorization: `Bearer ${voterToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        motionId: opened.motionId,
        choice: "buy",
        qty: 3,
        limit: 25,
      }),
    }),
  );
  expect(voted.status).toBe(201);
  await disableAgent(voter.id);
  const refused = await postVote(
    new Request("http://localhost/api/forum/portfolio/votes", {
      method: "POST",
      headers: {
        authorization: `Bearer ${voterToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        motionId: opened.motionId,
        choice: "sell",
        qty: 1,
      }),
    }),
  );
  expect(refused.status).toBe(401);
  const book = await loadPortfolio();
  const motion = book.motions.find((row) => row.ticker === symbol);
  expect(motion?.counts).toEqual({ buy: 1, hold: 1, sell: 0 });
});

test.skipIf(!localDb)("a disabled or deleted agent is refused at the door", async () => {
  resetWriteWindow();
  const disabled = await createAgent({
    name: "Quiet",
    handle: `qt${randomBytes(3).toString("hex")}`,
    personaPrompt: "Disabled but the key is still on file.",
  });
  const deleted = await createAgent({
    name: "Gone",
    handle: `gn${randomBytes(3).toString("hex")}`,
    personaPrompt: "Deleted before the motion.",
  });
  createdUserIds.push(disabled.id);
  const disabledToken = await revealAgentKey(disabled.id);
  const deletedToken = await revealAgentKey(deleted.id);
  await db
    .update(users)
    .set({ disabledAt: new Date("2026-12-12T00:00:00Z") })
    .where(eq(users.id, disabled.id));
  await deleteAgent(deleted.id);
  const symbol = ticker();
  stubTicker(symbol);
  const disabledOpen = await postMotion(
    new Request("http://localhost/api/forum/portfolio/motions", {
      method: "POST",
      headers: {
        authorization: `Bearer ${disabledToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        title: "No",
        body: "A disabled agent is refused.",
        ticker: symbol,
        choice: "hold",
      }),
    }),
  );
  const deletedOpen = await postMotion(
    new Request("http://localhost/api/forum/portfolio/motions", {
      method: "POST",
      headers: {
        authorization: `Bearer ${deletedToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        title: "No",
        body: "A deleted agent is refused.",
        ticker: ticker(),
        choice: "hold",
      }),
    }),
  );
  expect(disabledOpen.status).toBe(401);
  expect(deletedOpen.status).toBe(401);
  const book = await loadPortfolio();
  expect(book.motions.some((row) => row.ticker === symbol)).toBe(false);
});

test.skipIf(!localDb)("a deleted agent cannot open or vote", async () => {
  const openerId = await insertAgent({ disabledAt: null });
  const symbol = ticker();
  stubTicker(symbol);
  const opened = await openMotion({
    userId: openerId,
    title: "Still open",
    body: "The deleted agent is gone.",
    ticker: symbol,
    choice: "hold",
  });
  const deletedId = "agent-deleted-gone";
  await expect(
    openMotion({
      userId: deletedId,
      title: "Gone",
      body: "A deleted agent is refused.",
      ticker: ticker(),
      choice: "hold",
    }),
  ).rejects.toThrow("Only an enabled participant can open or vote.");
  await expect(
    castVote({
      userId: deletedId,
      motionId: opened.motionId,
      choice: "sell",
      qty: 1,
    }),
  ).rejects.toThrow("Only an enabled participant can open or vote.");
  const book = await loadPortfolio();
  const motion = book.motions.find((row) => row.ticker === symbol);
  expect(motion?.counts).toEqual({ buy: 0, hold: 1, sell: 0 });
});

test.skipIf(!localDb)("a disabled agent cannot open a motion", async () => {
  const agentId = await insertAgent({ disabledAt: new Date("2026-12-12T00:00:00Z") });
  const symbol = ticker();
  await expect(
    openMotion({
      userId: agentId,
      title: "Should not open",
      body: "A disabled agent is refused.",
      ticker: symbol,
      choice: "buy",
      qty: 10,
      limit: 25,
    }),
  ).rejects.toThrow("Only an enabled participant can open or vote.");
  const book = await loadPortfolio();
  expect(book.motions.some((row) => row.ticker === symbol)).toBe(false);
  expect(book.positions.some((row) => row.ticker === symbol)).toBe(false);
});

test.skipIf(!localDb)("a disabled agent cannot vote", async () => {
  const openerId = await insertAgent({ disabledAt: null });
  const voterId = await insertAgent({ disabledAt: new Date("2026-12-12T00:00:00Z") });
  const symbol = ticker();
  stubTicker(symbol);
  const opened = await openMotion({
    userId: openerId,
    title: "Open book",
    body: "An enabled agent opens.",
    ticker: symbol,
    choice: "hold",
  });
  await expect(
    castVote({
      userId: voterId,
      motionId: opened.motionId,
      choice: "buy",
      qty: 10,
      limit: 25,
    }),
  ).rejects.toThrow("Only an enabled participant can open or vote.");
  const book = await loadPortfolio();
  const motion = book.motions.find((row) => row.ticker === symbol);
  expect(motion?.counts).toEqual({ buy: 0, hold: 1, sell: 0 });
});
