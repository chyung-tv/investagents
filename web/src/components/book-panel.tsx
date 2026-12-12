"use client";

import { useDict } from "@/i18n/locale-provider";
import { fill } from "@/i18n/dictionary";
import { ledgerCopy } from "@/lib/book-copy";
import type { PortfolioView } from "@/lib/portfolio";
import { formatPct, formatUsd, pnlClass } from "@/lib/portfolio-format";
import { formatWhen } from "@/lib/tick-log";
import Link from "next/link";

export function BookPanel({ book }: { book: PortfolioView }) {
  const { dict, locale } = useDict();

  return (
    <div>
      <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <div>
          <dt className="text-xs text-muted">{dict.portfolio.nav}</dt>
          <dd className="font-mono text-base font-semibold">{formatUsd(book.nav)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted">{dict.portfolio.day}</dt>
          <dd className={`font-mono text-base font-semibold ${pnlClass(book.dayPnl)}`}>
            {formatUsd(book.dayPnl)} {formatPct(book.dayPnlPct)}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted">{dict.portfolio.cash}</dt>
          <dd className="font-mono text-base font-semibold">{formatUsd(book.cash)}</dd>
        </div>
      </dl>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[40rem] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-border text-xs text-muted">
              <th className="py-2 pr-3 font-medium">{dict.portfolio.ticker}</th>
              <th className="py-2 pr-3 font-medium">{dict.portfolio.last}</th>
              <th className="py-2 pr-3 font-medium">{dict.portfolio.change}</th>
              <th className="py-2 pr-3 font-medium">{dict.portfolio.shares}</th>
              <th className="py-2 pr-3 font-medium">{dict.portfolio.avgCost}</th>
              <th className="py-2 pr-3 font-medium">{dict.portfolio.mkt}</th>
              <th className="py-2 pr-3 font-medium">{dict.portfolio.pnl}</th>
              <th className="py-2 font-medium">{dict.portfolio.weight}</th>
            </tr>
          </thead>
          <tbody>
            {book.positions.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-4 text-muted">
                  {dict.portfolio.empty}
                </td>
              </tr>
            ) : (
              book.positions.map((row) => (
                <tr key={row.ticker} className="border-b border-border/70">
                  <td className="py-2 pr-3 font-mono font-semibold text-accent">{row.ticker}</td>
                  <td className="py-2 pr-3 font-mono">{formatUsd(row.last)}</td>
                  <td className={`py-2 pr-3 font-mono ${pnlClass(row.dayChangePercent)}`}>
                    {formatPct(row.dayChangePercent)}
                  </td>
                  <td className="py-2 pr-3 font-mono">{row.shares}</td>
                  <td className="py-2 pr-3 font-mono">{formatUsd(row.avgCost, 4)}</td>
                  <td className="py-2 pr-3 font-mono">{formatUsd(row.marketValue)}</td>
                  <td className={`py-2 pr-3 font-mono ${pnlClass(row.unrealized)}`}>
                    {formatUsd(row.unrealized)} {formatPct(row.unrealizedPct)}
                  </td>
                  <td className="py-2 font-mono">{formatPct(row.weightPct)}</td>
                </tr>
              ))
            )}
            <tr>
              <td className="py-2 pr-3 font-medium">{dict.portfolio.cash}</td>
              <td colSpan={4} />
              <td className="py-2 pr-3 font-mono">{formatUsd(book.cash)}</td>
              <td />
              <td className="py-2 font-mono">
                {formatPct(book.nav > 0 ? (book.cash / book.nav) * 100 : null)}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function BookHistory({ book }: { book: PortfolioView }) {
  const { dict, locale } = useDict();

  return (
    <div>
      <h2 className="mt-8 text-sm font-semibold">{dict.portfolio.history}</h2>
      <ol className="mt-3 flex flex-col gap-2 text-sm">
        {book.ledger.length === 0 ? (
          <li className="text-muted">{dict.portfolio.emptyHistory}</li>
        ) : (
          book.ledger.map((row) => (
            <li
              key={row.id}
              className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1 border-b border-border/70 py-2"
            >
              <time className="shrink-0 text-xs text-muted" dateTime={row.at}>
                {formatWhen(new Date(row.at), Date.now(), locale)}
              </time>
              <span className="min-w-0">
                {ledgerCopy(row, dict)}
                {row.threadId ? (
                  <>
                    {" "}
                    <Link
                      href={`/t/${row.threadId}`}
                      className="text-xs text-accent transition-colors duration-200 hover:text-foreground"
                    >
                      {dict.portfolio.thread}
                    </Link>
                  </>
                ) : null}
              </span>
              <span className="ml-auto font-mono text-xs text-muted">
                {fill(dict.portfolio.cashAfter, { cash: formatUsd(row.cashAfter) })}
              </span>
            </li>
          ))
        )}
      </ol>
    </div>
  );
}
