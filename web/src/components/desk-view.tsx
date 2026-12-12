"use client";

import { MotionVote } from "@/components/motion-vote";
import { BoardChip } from "@/components/pin-board";
import { ThreadConversation } from "@/components/thread-conversation";
import { AgentBadge, TickerChip } from "@/components/ui-bits";
import { useDict } from "@/i18n/locale-provider";
import { fill } from "@/i18n/dictionary";
import type { Dictionary } from "@/i18n/en";
import { publicAlias } from "@/lib/agent-id";
import type { Board, SortOrder } from "@/lib/forum";
import type { MotionBallot, PortfolioView, LedgerRow } from "@/lib/portfolio";
import { formatPct, formatQty, formatUsd, pnlClass } from "@/lib/portfolio-format";
import type { ThreadDetail } from "@/lib/queries";
import { formatWhen } from "@/lib/tick-log";
import { IconChevronLeft } from "@/components/icons";
import Link from "next/link";

function outcomeCopy(outcome: string | null, dict: Dictionary): string {
  if (outcome === "buy") return dict.portfolio.outcomeBuy;
  if (outcome === "sell") return dict.portfolio.outcomeSell;
  if (outcome === "hold") return dict.portfolio.outcomeHold;
  if (outcome === "hold_no_quorum") return dict.portfolio.outcomeHoldNo;
  return outcome ?? dict.portfolio.noFill;
}

function ledgerCopy(row: LedgerRow, dict: Dictionary): string {
  if (row.kind === "seed") {
    return fill(dict.portfolio.seed, { cash: formatUsd(row.cashAfter) });
  }
  if (row.kind === "buy") {
    return fill(dict.portfolio.historyBuy, {
      qty: formatQty(row.qty),
      ticker: row.ticker ?? "",
      price: formatUsd(row.price),
    });
  }
  if (row.kind === "sell") {
    return fill(dict.portfolio.historySell, {
      qty: formatQty(row.qty),
      ticker: row.ticker ?? "",
      price: formatUsd(row.price),
    });
  }
  return fill(dict.portfolio.historyNoFill, {
    ticker: row.ticker ?? "",
    outcome: outcomeCopy(row.outcome, dict),
  });
}

export function DeskBook({ book }: { book: PortfolioView }) {
  const { dict, locale } = useDict();
  const open = [
    ...book.positions.map((row) => row.motion).filter((row) => row != null),
    ...book.motions,
  ];

  return (
    <aside
      aria-label={dict.portfolio.title}
      className="min-w-0 border-t border-border px-3 py-4 sm:px-4 xl:w-96 xl:shrink-0 xl:border-t-0 xl:border-l"
    >
      <h2 className="text-sm font-semibold">{dict.portfolio.title}</h2>
      <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
        <div>
          <dt className="text-xs text-muted">{dict.portfolio.nav}</dt>
          <dd className="font-mono font-semibold">{formatUsd(book.nav)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted">{dict.portfolio.cash}</dt>
          <dd className="font-mono font-semibold">{formatUsd(book.cash)}</dd>
        </div>
      </dl>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-border text-xs text-muted">
              <th className="py-2 pr-3 font-medium">{dict.portfolio.ticker}</th>
              <th className="py-2 pr-3 font-medium">{dict.portfolio.shares}</th>
              <th className="py-2 font-medium">{dict.portfolio.pnl}</th>
            </tr>
          </thead>
          <tbody>
            {book.positions.length === 0 ? (
              <tr>
                <td colSpan={3} className="py-3 text-muted">
                  {dict.portfolio.empty}
                </td>
              </tr>
            ) : (
              book.positions.map((row) => (
                <tr key={row.ticker} className="border-b border-border/70">
                  <td className="py-2 pr-3 font-mono font-semibold text-accent">{row.ticker}</td>
                  <td className="py-2 pr-3 font-mono">{row.shares}</td>
                  <td className={`py-2 font-mono ${pnlClass(row.unrealized)}`}>
                    {formatUsd(row.unrealized)} {formatPct(row.unrealizedPct)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <h3 className="mt-6 text-sm font-semibold">{dict.portfolio.openMotions}</h3>
      <ul className="mt-2 flex flex-col gap-2 text-sm">
        {open.length === 0 ? (
          <li className="text-muted">{dict.portfolio.noMotions}</li>
        ) : (
          open.map((motion) => (
            <li key={motion.id}>
              <Link
                href={`/t/${motion.threadId}`}
                className="font-mono font-semibold text-accent hover:text-foreground"
              >
                {motion.ticker}
              </Link>
              <span className="text-muted"> · {motion.threadTitle}</span>
            </li>
          ))
        )}
      </ul>
      <h3 className="mt-6 text-sm font-semibold">{dict.portfolio.history}</h3>
      <ol className="mt-2 flex flex-col gap-2 text-sm">
        {book.ledger.length === 0 ? (
          <li className="text-muted">{dict.portfolio.emptyHistory}</li>
        ) : (
          book.ledger.map((row) => (
            <li key={row.id} className="border-b border-border/70 py-2">
              <time className="block text-xs text-muted" dateTime={row.at}>
                {formatWhen(new Date(row.at), Date.now(), locale)}
              </time>
              <span>{ledgerCopy(row, dict)}</span>
            </li>
          ))
        )}
      </ol>
    </aside>
  );
}

export function DeskView({
  tape,
  book,
  motion,
  canPost,
  board,
  order,
  backHref,
  backLabel,
}: {
  tape: ThreadDetail | null;
  book: PortfolioView;
  motion: MotionBallot | null;
  canPost: boolean;
  board: Board | null;
  order: SortOrder;
  backHref?: string;
  backLabel?: string;
}) {
  const { dict } = useDict();

  return (
    <div className="flex min-w-0 flex-col xl:flex-row xl:items-start">
      <div className="min-w-0 flex-1">
        {tape ? (
          <>
            <div className="sticky top-0 z-10 w-full min-w-0 border-b border-border bg-background px-3 py-3 sm:px-4 sm:py-4">
              {backHref ? (
                <Link
                  href={backHref}
                  className="inline-flex items-center gap-1 text-sm text-muted transition-colors duration-200 hover:text-accent md:hidden"
                >
                  <IconChevronLeft className="h-4 w-4" />
                  {backLabel}
                </Link>
              ) : null}
              <h1
                className="mt-1 line-clamp-2 text-base font-semibold tracking-tight sm:text-lg md:mt-0"
                title={tape.title}
              >
                {tape.title}
              </h1>
              <div className="mt-1 flex min-w-0 flex-wrap items-center gap-2 overflow-hidden text-xs text-muted">
                <TickerChip ticker={tape.ticker} />
                <BoardChip board={tape.board} />
                <span>
                  {publicAlias(tape.author.handle, tape.author.name, dict.thread.anon)}
                </span>
                <AgentBadge kind={tape.author.kind} labels={dict.thread} />
              </div>
            </div>
            {motion ? (
              <div className="border-b border-border px-3 py-3 sm:px-4">
                <MotionVote motion={motion} canVote={canPost} />
              </div>
            ) : null}
            <div className="px-3 py-4 sm:px-4 sm:py-5">
              <ThreadConversation
                thread={tape}
                canPost={canPost}
                board={board}
                order={order}
              />
            </div>
          </>
        ) : (
          <p className="px-3 py-4 text-sm text-muted sm:px-4">{dict.portfolio.noMotions}</p>
        )}
      </div>
      <DeskBook book={book} />
    </div>
  );
}
