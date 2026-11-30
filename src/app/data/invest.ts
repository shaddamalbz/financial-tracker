import type { AppData, Holding, ISODate, Quote, Valuation } from "./types";
import { balancesAt } from "./ledger";
import { today } from "../lib/dates";

/* ==========================================================================
   Investments: what your holdings are worth, from the last fetched prices.
   - An investment account's ledger balance is the money you PUT IN
     (opening balance + transfers in − transfers out).
   - Its market value is the sum of its holdings at current prices. An
     account with no holdings is worth what you put in.
   - Past market values come from daily snapshots (Valuation), taken each
     time prices refresh. Money moved in after a snapshot counts at face value.
   ========================================================================== */

export const SHARES_PER_LOT = 100;

export const quoteKey = (h: Pick<Holding, "kind" | "symbol">) => `${h.kind}:${h.symbol.trim().toUpperCase()}`;

/** Quote key of the Rupiah price of one US dollar. */
export const USD_KEY = "fx:USD";

/** Shares or coins actually held (IDX quantities are in lots). */
export const unitsOf = (h: Holding) => (h.kind === "idx" ? h.quantity * SHARES_PER_LOT : h.quantity);

export interface HoldingValue {
  holding: Holding;
  /** Price per share / coin, null until fetched (always null for "other") */
  price: number | null;
  /** Market value now; null if there's no price yet */
  value: number | null;
  /** What you paid in total (0 = unknown) */
  cost: number;
  gain: number | null;
  gainPct: number | null;
  /** Change since the previous close (stocks) or 24 h ago (crypto) */
  dayChange: number | null;
  quote?: Quote;
  /** US stocks: profit from the stock's own move, at today's dollar rate */
  stockGain?: number | null;
  /** US stocks: profit from the dollar's move since you bought (needs costIdr) */
  fxGain?: number | null;
}

export function valueHolding(h: Holding, quotes: Record<string, Quote>): HoldingValue {
  if (h.kind === "other") {
    const value = h.manualValue ?? 0;
    const cost = h.avgPrice;
    const gain = cost > 0 ? value - cost : null;
    return { holding: h, price: null, value, cost, gain, gainPct: gain !== null ? gain / cost : null, dayChange: null };
  }
  const quote = quotes[quoteKey(h)];
  const units = unitsOf(h);
  const price = quote?.price ?? null;
  const value = price !== null ? Math.round(price * units) : null;
  const dayChange = quote?.prevClose ? Math.round((quote.price - quote.prevClose) * units) : null;
  if (h.kind === "us") {
    /* Two things move a US stock's Rupiah value: the stock (in dollars) and
       the dollar itself. Value is always shares × dollar price × today's rate.
       - stock part:    (price now − average price) in $, at today's rate
       - currency part: what's left of the Rupiah profit, which needs the
                        Rupiah actually paid (costIdr). Without it, cost is the
                        dollar average at today's rate: stock part only. */
    const usd = quotes[USD_KEY]?.price;
    const costAtToday = usd && h.avgPrice ? Math.round(h.avgPrice * units * usd) : 0;
    const cost = h.costIdr ?? costAtToday;
    const gain = value !== null && cost > 0 ? value - cost : null;
    const stockGain = value !== null && costAtToday > 0 ? value - costAtToday : null;
    const fxGain = gain !== null && stockGain !== null && h.costIdr ? gain - stockGain : null;
    return { holding: h, price, value, cost, gain, gainPct: gain !== null ? gain / cost : null, dayChange, quote, stockGain, fxGain };
  }
  const cost = Math.round(h.avgPrice * units);
  const gain = value !== null && cost > 0 ? value - cost : null;
  return { holding: h, price, value, cost, gain, gainPct: gain !== null ? gain / cost : null, dayChange, quote };
}

export interface AccountValue {
  /** Money put in: the ledger balance */
  invested: number;
  /** Market value (= invested when there are no holdings) */
  value: number;
  holdings: HoldingValue[];
  /** Holdings still waiting for a first price (counted at cost meanwhile) */
  unpriced: number;
  /** Oldest price used, ms (null when nothing is priced) */
  pricedAt: number | null;
}

/** Market value of every investment account, from the last fetched prices. */
export function accountValues(data: AppData, balances: Map<string, number> = balancesAt(data)): Map<string, AccountValue> {
  const out = new Map<string, AccountValue>();
  const { holdings, quotes } = data.settings;
  for (const a of data.accounts) {
    if (a.role !== "investment") continue;
    const invested = balances.get(a.id) ?? 0;
    const hv = holdings.filter((h) => h.accountId === a.id).map((h) => valueHolding(h, quotes));
    hv.sort((x, y) => (y.value ?? y.cost) - (x.value ?? x.cost));
    let value = 0;
    let unpriced = 0;
    let pricedAt: number | null = null;
    for (const v of hv) {
      if (v.value === null) unpriced++;
      value += v.value ?? v.cost;
      if (v.quote) pricedAt = pricedAt === null ? v.quote.at : Math.min(pricedAt, v.quote.at);
    }
    out.set(a.id, { invested, value: hv.length ? value : invested, holdings: hv, unpriced, pricedAt });
  }
  return out;
}

/** What to measure profit against: the money put in when it's recorded,
 *  otherwise what the holdings cost (from their average prices). */
export function basisOf(v: { invested: number; holdings: HoldingValue[] }): { label: "Put in" | "Paid"; amount: number } | null {
  if (v.invested > 0) return { label: "Put in", amount: v.invested };
  const cost = v.holdings.reduce((s, h) => s + h.cost, 0);
  return cost > 0 && v.holdings.every((h) => h.cost > 0) ? { label: "Paid", amount: cost } : null;
}

/** Balances with investment accounts at market value (right now). */
export function liveBalances(data: AppData, balances: Map<string, number>): Map<string, number> {
  const out = new Map(balances);
  for (const [id, v] of accountValues(data, balances)) out.set(id, v.value);
  return out;
}

/** Today's market values, to keep as history. Only accounts with holdings. */
export function snapshot(data: AppData, date: ISODate): Valuation {
  const accounts: Valuation["accounts"] = {};
  for (const [id, v] of accountValues(data)) {
    if (v.holdings.length) accounts[id] = { value: v.value, invested: v.invested };
  }
  return { date, accounts };
}

/** Latest snapshot of `accountId` on or before `day`. Before the first one,
 *  the first one: holdings you add today were already yours before, so
 *  entering them mustn't look like growth (same idea as an opening balance). */
function snapshotFor(valuations: Valuation[], accountId: string, day: ISODate) {
  let best: Valuation["accounts"][string] | undefined;
  let bestDate = "";
  let first: Valuation["accounts"][string] | undefined;
  let firstDate = "9999-12-31";
  for (const v of valuations) {
    const a = v.accounts[accountId];
    if (!a) continue;
    if (v.date <= day && v.date >= bestDate) {
      best = a;
      bestDate = v.date;
    }
    if (v.date < firstDate) {
      first = a;
      firstDate = v.date;
    }
  }
  return best ?? first;
}

/** Market value of an investment account at the end of a past `day`. */
function pastValue(data: AppData, accountId: string, investedThen: number, day: ISODate) {
  const snap = snapshotFor(data.settings.valuations, accountId, day);
  return snap ? snap.value + (investedThen - snap.invested) : investedThen;
}

/** Balances at the end of `day` (default: everything logged), investments at market value. */
export function valuedBalancesAt(data: AppData, day?: ISODate): Map<string, number> {
  const bal = balancesAt(data, day);
  if (!day || day >= today()) return liveBalances(data, bal);
  for (const a of data.accounts) {
    if (a.role === "investment") bal.set(a.id, pastValue(data, a.id, bal.get(a.id) ?? 0, day));
  }
  return bal;
}

/** Same, for the rows of dailyBalances(): investment columns become market value. */
export function valueRows<R extends { date: ISODate; total: number }>(data: AppData, rows: R[]): R[] {
  const inv = data.accounts.filter((a) => a.role === "investment" && !a.archived);
  if (!inv.length) return rows;
  const t = today();
  const live = accountValues(data);
  return rows.map((r) => {
    const row: Record<string, number | string> = { ...r };
    let total = r.total;
    for (const a of inv) {
      const invested = Number(row[a.id] ?? 0);
      const v = r.date >= t ? (live.get(a.id)?.value ?? invested) : pastValue(data, a.id, invested, r.date);
      total += v - invested;
      row[a.id] = v;
    }
    row.total = total;
    return row as R;
  });
}

/** "0,00001" · "1,5" · "1.200": quantities in Indonesian style, up to 8 decimals. */
const qty = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 8 });
export const fmtQty = (n: number) => qty.format(n);

const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });
/** $187.42 */
export const fmtUsd = (n: number) => dollars.format(n);

/** Price per share / coin: whole Rupiah, or a few significant digits for tiny coins. */
const small = new Intl.NumberFormat("id-ID", { maximumSignificantDigits: 4 });
export const fmtPrice = (n: number) => `Rp ${n >= 100 ? qty.format(Math.round(n)) : small.format(n)}`;

/** Parse "0,00001" or "0.00001" (quantities have no thousands separators). */
export function parseQty(s: string): number {
  const n = Number(s.trim().replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(n) && n > 0 ? n : 0;
}
