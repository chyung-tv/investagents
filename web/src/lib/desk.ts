import { loadPortfolio, type MotionBallot, type PortfolioView } from "./portfolio";
import { getThread, type ThreadDetail } from "./queries";

export type Desk = {
  arrival: MotionBallot | null;
  tape: ThreadDetail | null;
  book: PortfolioView;
};

function openMotions(book: PortfolioView): MotionBallot[] {
  const seen = new Set<string>();
  const rows: MotionBallot[] = [];
  for (const motion of [...book.positions.map((row) => row.motion), ...book.motions]) {
    if (!motion || motion.status !== "open" || seen.has(motion.id)) continue;
    seen.add(motion.id);
    rows.push(motion);
  }
  rows.sort((a, b) => (a.openedAt < b.openedAt ? 1 : a.openedAt > b.openedAt ? -1 : 0));
  return rows;
}

/** The desk a visitor reads. No viewer means unsigned. */
export async function loadDesk(viewerId?: string | null): Promise<Desk> {
  const book = await loadPortfolio(viewerId);
  const arrival = openMotions(book)[0] ?? null;
  const tape = arrival
    ? await getThread(arrival.threadId, { viewerId: viewerId ?? null })
    : null;
  return { arrival, tape, book };
}
