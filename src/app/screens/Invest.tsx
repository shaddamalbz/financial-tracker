import * as React from "react";
import { Button, PlusIcon, chartColor } from "../../ds";
import { accountValues, basisOf, fmtPrice, fmtQty, fmtUsd, type AccountValue, type HoldingValue } from "../data/invest";
import { refreshPrices } from "../data/store";
import type { Account, AppData } from "../data/types";
import { fmtDay, today, toISO } from "../lib/dates";
import { rp } from "../lib/format";
import { HoldingDialog, type HoldingTarget } from "../sheets/HoldingDialog";
import { Card, CardHeader, Money } from "../ui/parts";
import { RefreshIcon } from "../ui/icons";
import { toast } from "../ui/toast";

/* ==========================================================================
   Investment pieces shared by Home and Accounts.
   ========================================================================== */

const pct = new Intl.NumberFormat("id-ID", { style: "percent", maximumFractionDigits: 1, signDisplay: "exceptZero" });
export const fmtPct = (v: number) => pct.format(v);

const time = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" });

/** "today 14:05" · "28 Nov 14:05" */
export function fmtUpdated(ms: number) {
  const d = new Date(ms);
  const day = toISO(d);
  return `${day === today() ? "today" : fmtDay(day)} ${time.format(d)}`;
}

/** Gain with its percentage: "+Rp 120.000 (+4,2%)" */
export function Gain({ value, pct: p }: { value: number; pct: number | null }) {
  return (
    <span className="gain" data-dir={value > 0 ? "up" : value < 0 ? "down" : undefined}>
      {rp(value, { sign: true })}
      {p !== null && Number.isFinite(p) && ` (${fmtPct(p)})`}
    </span>
  );
}

/** One holding: ticker badge, what you hold, value and profit. */
export function HoldingRow({ hv, account, onOpen }: { hv: HoldingValue; account?: Account; onOpen: () => void }) {
  const h = hv.holding;
  const what =
    h.kind === "idx"
      ? `${fmtQty(h.quantity)} lot${h.avgPrice ? ` · avg ${fmtPrice(h.avgPrice)}` : ""}`
      : h.kind === "us"
        ? `${fmtQty(h.quantity)} ${h.quantity === 1 ? "share" : "shares"}${h.avgPrice ? ` · avg ${fmtUsd(h.avgPrice)}` : ""}`
        : h.kind === "crypto"
        ? `${fmtQty(h.quantity)} ${h.symbol}${hv.price !== null ? ` · ${fmtPrice(hv.price)}` : ""}`
        : "Value you typed in";
  return (
    <li>
      <button type="button" className="txn-row holding-row" onClick={onOpen}>
        <span className="ticker-badge" style={{ "--acc": chartColor(account?.color ?? 5) } as React.CSSProperties} aria-hidden="true">
          {h.kind === "other" ? h.symbol.slice(0, 2) : h.symbol.slice(0, 4)}
        </span>
        <span className="txn-main">
          <span className="txn-title">{h.symbol}</span>
          <span className="txn-sub">
            {what}
            {account ? ` · ${account.name}` : ""}
          </span>
        </span>
        <span className="holding-amount">
          <span className="money">{hv.value !== null ? rp(hv.value) : "No price yet"}</span>
          {hv.gain !== null ? <Gain value={hv.gain} pct={hv.gainPct} /> : hv.value === null ? <span className="txn-sub">Refresh when online</span> : null}
        </span>
      </button>
    </li>
  );
}

/** Refresh prices now, with the result as a toast. */
export function RefreshButton({ size }: { size?: "sm" | "md" }) {
  const [busy, setBusy] = React.useState(false);
  return (
    <Button
      variant="ghost"
      size={size}
      startIcon={<RefreshIcon />}
      data-busy={busy ? "" : undefined}
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          const r = await refreshPrices();
          if (r.offline) toast("You're offline. Showing the last prices.");
          else if (r.errors.length) toast(r.errors.join(" "), { duration: 6000 });
          else toast("Prices updated");
        } finally {
          setBusy(false);
        }
      }}
    >
      {busy ? "Updating…" : "Refresh"}
    </Button>
  );
}

/** Totals across investment accounts. */
export function investTotals(values: Map<string, AccountValue>) {
  let value = 0;
  let invested = 0;
  let day = 0;
  let hasDay = false;
  let pricedAt: number | null = null;
  let count = 0;
  let held = 0;
  for (const v of values.values()) {
    value += v.value;
    invested += v.invested;
    count += v.holdings.length;
    if (v.holdings.length) held += v.value;
    for (const h of v.holdings) {
      if (h.dayChange !== null) {
        day += h.dayChange;
        hasDay = true;
      }
    }
    if (v.pricedAt !== null) pricedAt = pricedAt === null ? v.pricedAt : Math.min(pricedAt, v.pricedAt);
  }
  // Profit is measured per account (put in, or else cost), then added up
  const bases = [...values.values()].filter((v) => v.holdings.length).map(basisOf);
  const basis =
    bases.length && bases.every((b) => b !== null)
      ? {
          label: bases.every((b) => b!.label === "Put in") ? "Put in" : bases.every((b) => b!.label === "Paid") ? "Paid" : "Cost",
          amount: bases.reduce((s, b) => s + b!.amount, 0),
        }
      : null;
  return { value, invested, held, basis, day: hasDay ? day : null, pricedAt, count };
}

/* --------------------------------------------------------------------------
   Home card: everything you hold, at today's prices
   -------------------------------------------------------------------------- */

export function InvestCard({ data, onSetUp }: { data: AppData; onSetUp: () => void }) {
  const [target, setTarget] = React.useState<HoldingTarget | null>(null);
  const values = React.useMemo(() => accountValues(data), [data]);
  const accounts = data.accounts.filter((a) => a.role === "investment" && !a.archived);
  if (accounts.length === 0) return null;
  const tot = investTotals(values);
  const byId = new Map(data.accounts.map((a) => [a.id, a]));
  const rows = [...values.values()].flatMap((v) => v.holdings).sort((a, b) => (b.value ?? b.cost) - (a.value ?? a.cost));

  if (tot.count === 0) {
    return (
      <Card className="prompt prompt-quiet">
        <div className="prompt-text">
          <h2 className="title">Investments</h2>
          <p>Add what you hold in {accounts.map((a) => a.name).join(" and ")} and Kas keeps its value up to date whenever you're online.</p>
        </div>
        <Button size="lg" startIcon={<PlusIcon />} onClick={onSetUp}>
          Add holdings
        </Button>
      </Card>
    );
  }

  return (
    <Card className="invest">
      <CardHeader title="Investments" sub={tot.pricedAt ? `Prices from ${fmtUpdated(tot.pricedAt)}` : "Prices not fetched yet"} aside={<RefreshButton />} />
      <p className="kept-value">{rp(tot.value)}</p>
      <dl className="facts">
        {tot.basis && (tot.pricedAt !== null || rows.every((r) => r.holding.kind === "other")) && (
          <>
            <div>
              <dt>{tot.basis.label}</dt>
              <dd>{rp(tot.basis.amount)}</dd>
            </div>
            <div>
              <dt>Profit</dt>
              <dd>
                <Gain value={tot.held - tot.basis.amount} pct={(tot.held - tot.basis.amount) / tot.basis.amount} />
              </dd>
            </div>
          </>
        )}
        {tot.day !== null && (
          <div>
            <dt>Today</dt>
            <dd>
              <Money value={tot.day} sign flow={tot.day > 0 ? "in" : undefined} />
            </dd>
          </div>
        )}
      </dl>
      <ul className="txn-list">
        {rows.map((hv) => (
          <HoldingRow key={hv.holding.id} hv={hv} account={byId.get(hv.holding.accountId)} onOpen={() => setTarget(hv.holding)} />
        ))}
      </ul>
      <HoldingDialog target={target} onClose={() => setTarget(null)} />
    </Card>
  );
}
