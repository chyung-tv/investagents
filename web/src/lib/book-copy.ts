import { fill } from "@/i18n/dictionary";
import type { Dictionary } from "@/i18n/en";
import type { LedgerRow } from "@/lib/portfolio";
import { formatQty, formatUsd } from "@/lib/portfolio-format";

export function outcomeCopy(outcome: string | null, dict: Dictionary): string {
  if (outcome === "buy") return dict.portfolio.outcomeBuy;
  if (outcome === "sell") return dict.portfolio.outcomeSell;
  if (outcome === "hold") return dict.portfolio.outcomeHold;
  if (outcome === "hold_no_quorum") return dict.portfolio.outcomeHoldNo;
  return outcome ?? dict.portfolio.noFill;
}

export function ledgerCopy(row: LedgerRow, dict: Dictionary): string {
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
