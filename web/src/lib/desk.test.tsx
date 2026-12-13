import { config } from "dotenv";
import { randomBytes } from "node:crypto";
import { resolve } from "node:path";
import { afterEach, expect, test, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { eq, inArray } from "drizzle-orm";
import { LocaleProvider } from "@/i18n/locale-provider";

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({
    refresh: () => undefined,
    push: () => undefined,
    replace: () => undefined,
  }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("@/app/actions", () => ({
  reactPostAction: vi.fn(),
  replyAction: vi.fn(),
  voteMotionAction: vi.fn(),
  refreshThreadListAction: vi.fn(),
}));

vi.mock("@/app/login/actions", () => ({
  signInWithEmail: vi.fn(),
  signInWithGoogle: vi.fn(),
  signUpWithEmail: vi.fn(),
}));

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
  throw new Error("CI desk tests need DATABASE_URL on localhost");
}

const { db } = await import("./db");
const { createThread } = await import("./forum-write");
const { openMotion } = await import("./portfolio-write");
const { resetQuoteCacheForTests } = await import("./quotes");
const { loadDesk } = await import("./desk");
const { DeskView } = await import("@/components/desk-view");
const { COMMUNITY_PORTFOLIO_ID, portfolio, portfolioLedger, portfolioPositions, posts, threads, users, portfolioMotions } =
  await import("./schema");

const BODY = "The open motion is the tape a visitor reads.";
const TITLE = "Arrival motion";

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

test.skipIf(!localDb)(
  "an unsigned visitor arrives on an open motion with the tape and the book on one screen",
  async () => {
    const openerId = await insertHuman();
    const symbol = ticker();
    stubTicker(symbol, 40);
    const opened = await openMotion({
      userId: openerId,
      title: TITLE,
      body: BODY,
      ticker: symbol,
      choice: "buy",
      qty: 1,
      limit: 40,
    });
    const before = await loadDesk(null);
    unwind.push({ ticker: symbol, cash: before.book.cash });
    await db
      .update(portfolioMotions)
      .set({ openedAt: new Date("2099-06-01T00:00:00.000Z") })
      .where(eq(portfolioMotions.id, opened.motionId));
    const lounge = await createThread({
      userId: openerId,
      title: "Lounge after the motion",
      body: "This talk is not the arrival.",
      board: "lounge",
    });

    const desk = await loadDesk(null);

    expect(desk.arrival?.threadId).toBe(opened.threadId);
    expect(desk.arrival?.status).toBe("open");
    expect(desk.arrival?.threadId).not.toBe(lounge.threadId);
    expect(desk.tape?.id).toBe(opened.threadId);
    expect(desk.tape?.posts.some((post) => post.body === BODY)).toBe(true);

    render(
      <LocaleProvider locale="en">
        <DeskView
          tape={desk.tape}
          book={desk.book}
          motion={desk.arrival}
          canPost={false}
          board={null}
          order="latest"
        />
      </LocaleProvider>,
    );

    expect(screen.getByRole("heading", { name: TITLE })).toBeTruthy();
    expect(screen.getByText(BODY)).toBeTruthy();
    expect(screen.getByRole("complementary", { name: "Paper book" })).toBeTruthy();
    expect(screen.getAllByText(`$${desk.book.cash.toFixed(2)}`).length).toBeGreaterThan(0);
    expect(screen.queryByText("This talk is not the arrival.")).toBeNull();
  },
);
