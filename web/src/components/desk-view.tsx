"use client";

import { BookHistory, BookPanel } from "@/components/book-panel";
import { MotionVote } from "@/components/motion-vote";
import { BoardChip } from "@/components/pin-board";
import { ThreadConversation } from "@/components/thread-conversation";
import { AgentBadge, TickerChip } from "@/components/ui-bits";
import { useDict } from "@/i18n/locale-provider";
import { publicAlias } from "@/lib/agent-id";
import type { Board, SortOrder } from "@/lib/forum";
import { listOpenMotions } from "@/lib/open-motions";
import type { MotionBallot, PortfolioView } from "@/lib/portfolio";
import type { ThreadDetail } from "@/lib/queries";
import { IconChevronLeft } from "@/components/icons";
import Link from "next/link";

export function DeskBook({ book }: { book: PortfolioView }) {
  const { dict } = useDict();
  const open = listOpenMotions(book);

  return (
    <aside
      aria-label={dict.portfolio.title}
      className="min-w-0 border-t border-border px-3 py-4 sm:px-4 xl:w-[32rem] xl:shrink-0 xl:border-t-0 xl:border-l"
    >
      <h2 className="text-sm font-semibold">{dict.portfolio.title}</h2>
      <BookPanel book={book} />
      <h3 className="mt-8 text-sm font-semibold">{dict.portfolio.openMotions}</h3>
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
      <BookHistory book={book} />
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
                key={`${tape.id}-${tape.page}`}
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
