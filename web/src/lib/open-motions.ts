import type { MotionBallot, PortfolioView } from "@/lib/portfolio";

/** Open ballots, newest first. A ticker with shares is not listed twice. */
export function listOpenMotions(book: PortfolioView): MotionBallot[] {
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
