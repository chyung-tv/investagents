import { listOpenMotions } from "./open-motions";
import { loadPortfolio, type MotionBallot, type PortfolioView } from "./portfolio";
import { getThread, type ThreadDetail } from "./queries";

export type Desk = {
  arrival: MotionBallot | null;
  tape: ThreadDetail | null;
  book: PortfolioView;
};

/** The desk a visitor reads. No viewer means unsigned. */
export async function loadDesk(viewerId?: string | null): Promise<Desk> {
  const book = await loadPortfolio(viewerId);
  const arrival = listOpenMotions(book)[0] ?? null;
  const tape = arrival
    ? await getThread(arrival.threadId, { viewerId: viewerId ?? null })
    : null;
  return { arrival, tape, book };
}
