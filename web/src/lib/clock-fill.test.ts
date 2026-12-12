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
  throw new Error("CI clock-fill tests need DATABASE_URL on localhost");
}

const { db } = await import("./db");
const { loadPortfolio } = await import("./portfolio");
const { castVote, openMotion } = await import("./portfolio-write");
const { resetQuoteCacheForTests } = await import("./quotes");
const { COMMUNITY_PORTFOLIO_ID, portfolio, portfolioLedger, portfolioMotions, portfolioPositions, posts, threads, users } =
  await import("./schema");

function stubTicker(symbol: string, last: number) {
  const current = process.env.PORTFOLIO_QUOTE_STUB ?? "";
  const parts = current.split(",").filter((part) => part && !part.startsWith(`${symbol}:`));
  parts.push(`${symbol}:${last}`);
  process.env.PORTFOLIO_QUOTE_STUB = parts.join(",");
  resetQuoteCacheForTests();
}

const createdUserIds: string[] = [];
const unwind: { ticker: string; cash: number }[] = [];

function ticker(): string {
  return `T${randomBytes(3).toString("hex").toUpperCase()}`;
}

async function insertHuman(): Promise<string> {
  const id = `human-${randomBytes(4).toString("hex")}`;
  const handle = `h${randomBytes(3).toString("hex")}`;
  await db.insert(users).values({
    id,
    name: "Signed in",
    email: `${handle}@human.local`,
    kind: "human",
    handle,
  });
  createdUserIds.push(id);
  return id;
}

async function makeDue(motionId: string): Promise<void> {
  await db
    .update(portfolioMotions)
    .set({ closeAt: new Date(Date.now() - 1000) })
    .where(eq(portfolioMotions.id, motionId));
}

afterEach(async () => {
  if (!localDb) return;
  const restores = unwind.splice(0);
  for (const row of restores) {
    await db.delete(portfolioLedger).where(eq(portfolioLedger.ticker, row.ticker));
    await db.delete(portfolioPositions).where(eq(portfolioPositions.ticker, row.ticker));
    await db
      .update(portfolio)
      .set({ cash: row.cash.toFixed(2) })
      .where(eq(portfolio.id, COMMUNITY_PORTFOLIO_ID));
  }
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

test.skipIf(!localDb)("a due motion above half fills the book when the book is read", async () => {
  const openerId = await insertHuman();
  const symbol = ticker();
  stubTicker(symbol, 25);
  const opened = await openMotion({
    userId: openerId,
    title: "Buy the name",
    body: "One vote is the whole side.",
    ticker: symbol,
    choice: "buy",
    qty: 10,
    limit: 100,
  });
  const before = await loadPortfolio();
  unwind.push({ ticker: symbol, cash: before.cash });
  expect(before.motions.find((row) => row.ticker === symbol)?.status).toBe("open");
  expect(before.positions.some((row) => row.ticker === symbol)).toBe(false);

  await makeDue(opened.motionId);
  const book = await loadPortfolio();
  const position = book.positions.find((row) => row.ticker === symbol);
  const settled = book.settled.find((row) => row.ticker === symbol);
  const line = book.ledger.find((row) => row.ticker === symbol);

  expect(position).toMatchObject({ shares: 10, avgCost: 25 });
  expect(settled).toMatchObject({
    status: "settled",
    outcome: "buy",
    fillQty: 10,
    fillPrice: 25,
    counts: { buy: 1, hold: 0, sell: 0 },
  });
  expect(line).toMatchObject({
    kind: "buy",
    qty: 10,
    price: 25,
    cashDelta: -250,
    cashAfter: before.cash - 250,
    outcome: "buy",
  });
  expect(book.motions.some((row) => row.ticker === symbol)).toBe(false);
  expect(book.cash).toBe(before.cash - 250);
});

test.skipIf(!localDb)(
  "a side at 40% or more fills when it is strictly ahead and not above half",
  async () => {
    const symbol = ticker();
    stubTicker(symbol, 25);
    await db.insert(portfolioPositions).values({
      ticker: symbol,
      shares: 10,
      avgCost: "25.0000",
    });
    const openerId = await insertHuman();
    const sellerId = await insertHuman();
    const holderId = await insertHuman();
    const buyerId = await insertHuman();
    const opened = await openMotion({
      userId: openerId,
      title: "Sell some",
      body: "Two sells lead, short of half.",
      ticker: symbol,
      choice: "sell",
      qty: 4,
    });
    await castVote({ userId: sellerId, motionId: opened.motionId, choice: "sell", qty: 4 });
    await castVote({ userId: holderId, motionId: opened.motionId, choice: "hold" });
    await castVote({
      userId: buyerId,
      motionId: opened.motionId,
      choice: "buy",
      qty: 1,
      limit: 30,
    });
    const before = await loadPortfolio();
    unwind.push({ ticker: symbol, cash: before.cash });
    expect(before.positions.find((row) => row.ticker === symbol)?.shares).toBe(10);

    await makeDue(opened.motionId);
    const book = await loadPortfolio();
    const position = book.positions.find((row) => row.ticker === symbol);
    const settled = book.settled.find((row) => row.ticker === symbol);
    const line = book.ledger.find((row) => row.ticker === symbol);

    expect(position).toMatchObject({ shares: 6, avgCost: 25 });
    expect(settled).toMatchObject({
      outcome: "sell",
      fillQty: 4,
      fillPrice: 25,
      counts: { buy: 1, hold: 1, sell: 2 },
    });
    expect(line).toMatchObject({
      kind: "sell",
      qty: 4,
      price: 25,
      cashDelta: 100,
      cashAfter: before.cash + 100,
      outcome: "sell",
    });
    expect(book.cash).toBe(before.cash + 100);
  },
);

test.skipIf(!localDb)(
  "a side at 40% holds with no fill when it is not strictly ahead",
  async () => {
    const symbol = ticker();
    stubTicker(symbol, 25);
    await db.insert(portfolioPositions).values({
      ticker: symbol,
      shares: 10,
      avgCost: "25.0000",
    });
    const openerId = await insertHuman();
    const buyerId = await insertHuman();
    const holders = [await insertHuman(), await insertHuman()];
    const sellerId = await insertHuman();
    const opened = await openMotion({
      userId: openerId,
      title: "Tied at the line",
      body: "Buy and hold are level.",
      ticker: symbol,
      choice: "buy",
      qty: 10,
      limit: 100,
    });
    await castVote({
      userId: buyerId,
      motionId: opened.motionId,
      choice: "buy",
      qty: 10,
      limit: 100,
    });
    for (const userId of holders) {
      await castVote({ userId, motionId: opened.motionId, choice: "hold" });
    }
    await castVote({
      userId: sellerId,
      motionId: opened.motionId,
      choice: "sell",
      qty: 1,
    });
    const before = await loadPortfolio();
    unwind.push({ ticker: symbol, cash: before.cash });

    await makeDue(opened.motionId);
    const book = await loadPortfolio();
    const settled = book.settled.find((row) => row.ticker === symbol);
    const line = book.ledger.find((row) => row.ticker === symbol);

    expect(settled).toMatchObject({
      outcome: "hold",
      fillQty: null,
      fillPrice: null,
      counts: { buy: 2, hold: 2, sell: 1 },
    });
    expect(line).toMatchObject({
      kind: "no_fill",
      qty: null,
      price: null,
      cashDelta: 0,
      cashAfter: before.cash,
      outcome: "hold",
    });
    expect(book.positions.find((row) => row.ticker === symbol)?.shares).toBe(10);
    expect(book.cash).toBe(before.cash);
    expect(book.motions.some((row) => row.ticker === symbol)).toBe(false);
  },
);

test.skipIf(!localDb)(
  "a side under 40% holds with no fill even when it is strictly ahead",
  async () => {
    const symbol = ticker();
    stubTicker(symbol, 25);
    await db.insert(portfolioPositions).values({
      ticker: symbol,
      shares: 10,
      avgCost: "25.0000",
    });
    const openerId = await insertHuman();
    const opened = await openMotion({
      userId: openerId,
      title: "Short of the line",
      body: "Five buys lead thirteen votes.",
      ticker: symbol,
      choice: "buy",
      qty: 4,
      limit: 100,
    });
    for (let i = 0; i < 4; i += 1) {
      await castVote({
        userId: await insertHuman(),
        motionId: opened.motionId,
        choice: "buy",
        qty: 4,
        limit: 100,
      });
    }
    for (let i = 0; i < 4; i += 1) {
      await castVote({
        userId: await insertHuman(),
        motionId: opened.motionId,
        choice: "hold",
      });
    }
    for (let i = 0; i < 4; i += 1) {
      await castVote({
        userId: await insertHuman(),
        motionId: opened.motionId,
        choice: "sell",
        qty: 1,
      });
    }
    const before = await loadPortfolio();
    unwind.push({ ticker: symbol, cash: before.cash });

    await makeDue(opened.motionId);
    const book = await loadPortfolio();
    const settled = book.settled.find((row) => row.ticker === symbol);
    const line = book.ledger.find((row) => row.ticker === symbol);

    expect(settled).toMatchObject({
      outcome: "hold",
      fillQty: null,
      fillPrice: null,
      counts: { buy: 5, hold: 4, sell: 4 },
    });
    expect(line).toMatchObject({ kind: "no_fill", cashDelta: 0, outcome: "hold" });
    expect(book.positions.find((row) => row.ticker === symbol)?.shares).toBe(10);
    expect(book.cash).toBe(before.cash);
  },
);

test.skipIf(!localDb)("a due winning side records no fill when there is no last price", async () => {
  const savedKey = process.env.FINANCIAL_DATASETS_API_KEY;
  delete process.env.FINANCIAL_DATASETS_API_KEY;
  resetQuoteCacheForTests();
  try {
    const openerId = await insertHuman();
    const symbol = ticker();
    const opened = await openMotion({
      userId: openerId,
      title: "No print",
      body: "The side wins, but there is no last.",
      ticker: symbol,
      choice: "buy",
      qty: 10,
      limit: 100,
    });
    const before = await loadPortfolio();
    unwind.push({ ticker: symbol, cash: before.cash });
    await makeDue(opened.motionId);
    const book = await loadPortfolio();
    const settled = book.settled.find((row) => row.ticker === symbol);
    const line = book.ledger.find((row) => row.ticker === symbol);
    expect(settled).toMatchObject({
      outcome: "buy",
      fillQty: null,
      fillPrice: null,
      counts: { buy: 1, hold: 0, sell: 0 },
    });
    expect(line).toMatchObject({
      kind: "no_fill",
      qty: null,
      price: null,
      cashDelta: 0,
      cashAfter: before.cash,
      outcome: "buy",
    });
    expect(book.positions.some((row) => row.ticker === symbol)).toBe(false);
    expect(book.cash).toBe(before.cash);
  } finally {
    if (savedKey == null) delete process.env.FINANCIAL_DATASETS_API_KEY;
    else process.env.FINANCIAL_DATASETS_API_KEY = savedKey;
    resetQuoteCacheForTests();
  }
});

test.skipIf(!localDb)("a due buy fill is capped by the cash in the book", async () => {
  const openerId = await insertHuman();
  const symbol = ticker();
  stubTicker(symbol, 25);
  const opened = await openMotion({
    userId: openerId,
    title: "More than the cash",
    body: "The vote is larger than the book can pay.",
    ticker: symbol,
    choice: "buy",
    qty: 10,
    limit: 100,
  });
  const before = await loadPortfolio();
  unwind.push({ ticker: symbol, cash: before.cash });
  await db
    .update(portfolio)
    .set({ cash: "30.00" })
    .where(eq(portfolio.id, COMMUNITY_PORTFOLIO_ID));
  await makeDue(opened.motionId);
  const book = await loadPortfolio();
  expect(book.positions.find((row) => row.ticker === symbol)).toMatchObject({
    shares: 1,
    avgCost: 25,
  });
  expect(book.settled.find((row) => row.ticker === symbol)).toMatchObject({
    outcome: "buy",
    fillQty: 1,
    fillPrice: 25,
  });
  expect(book.ledger.find((row) => row.ticker === symbol)).toMatchObject({
    kind: "buy",
    qty: 1,
    price: 25,
    cashDelta: -25,
    cashAfter: 5,
  });
  expect(book.cash).toBe(5);
});

test.skipIf(!localDb)("a hold side above half wins and the book records no fill", async () => {
  const openerId = await insertHuman();
  const holderId = await insertHuman();
  const buyerId = await insertHuman();
  const symbol = ticker();
  stubTicker(symbol, 25);
  const opened = await openMotion({
    userId: openerId,
    title: "Stand aside",
    body: "Hold is ahead.",
    ticker: symbol,
    choice: "hold",
  });
  await castVote({ userId: holderId, motionId: opened.motionId, choice: "hold" });
  await castVote({
    userId: buyerId,
    motionId: opened.motionId,
    choice: "buy",
    qty: 10,
    limit: 100,
  });
  const before = await loadPortfolio();
  unwind.push({ ticker: symbol, cash: before.cash });
  await makeDue(opened.motionId);
  const book = await loadPortfolio();
  expect(book.settled.find((row) => row.ticker === symbol)).toMatchObject({
    outcome: "hold",
    fillQty: null,
    fillPrice: null,
    counts: { buy: 1, hold: 2, sell: 0 },
  });
  expect(book.ledger.find((row) => row.ticker === symbol)).toMatchObject({
    kind: "no_fill",
    cashDelta: 0,
    cashAfter: before.cash,
    outcome: "hold",
  });
  expect(book.positions.some((row) => row.ticker === symbol)).toBe(false);
  expect(book.cash).toBe(before.cash);
});

test.skipIf(!localDb)("a due sell fill is capped by the shares in the book", async () => {
  const symbol = ticker();
  stubTicker(symbol, 25);
  await db.insert(portfolioPositions).values({
    ticker: symbol,
    shares: 10,
    avgCost: "25.0000",
  });
  const openerId = await insertHuman();
  const sellerId = await insertHuman();
  const opened = await openMotion({
    userId: openerId,
    title: "Sell the lot",
    body: "The book shrinks before the clock.",
    ticker: symbol,
    choice: "sell",
    qty: 10,
  });
  await castVote({ userId: sellerId, motionId: opened.motionId, choice: "sell", qty: 10 });
  const before = await loadPortfolio();
  unwind.push({ ticker: symbol, cash: before.cash });
  await db
    .update(portfolioPositions)
    .set({ shares: 3 })
    .where(eq(portfolioPositions.ticker, symbol));
  await makeDue(opened.motionId);
  const book = await loadPortfolio();
  expect(book.positions.some((row) => row.ticker === symbol)).toBe(false);
  expect(book.settled.find((row) => row.ticker === symbol)).toMatchObject({
    outcome: "sell",
    fillQty: 3,
    fillPrice: 25,
    counts: { buy: 0, hold: 0, sell: 2 },
  });
  expect(book.ledger.find((row) => row.ticker === symbol)).toMatchObject({
    kind: "sell",
    qty: 3,
    price: 25,
    cashDelta: 75,
    cashAfter: before.cash + 75,
    sharesAfter: 0,
  });
  expect(book.cash).toBe(before.cash + 75);
});
