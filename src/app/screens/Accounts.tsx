import * as React from "react";
import { Button, PlusIcon, chartColor } from "../../ds";
import { ROLE_LABEL } from "../data/defaults";
import { activeAccounts, balancesAt, currentCycle, netWorth } from "../data/ledger";
import { accountValues, basisOf, liveBalances, valuedBalancesAt, type AccountValue } from "../data/invest";
import { useData } from "../data/store";
import type { Account } from "../data/types";
import { addDays, today } from "../lib/dates";
import { rp } from "../lib/format";
import { AccountDialog, MatchBalanceDialog } from "../sheets/Dialogs";
import { HoldingDialog, type HoldingTarget } from "../sheets/HoldingDialog";
import type { Draft } from "../sheets/TxnSheet";
import { Card, Money } from "../ui/parts";
import { ArrowDownIcon, CashIcon, PencilIcon, ScaleIcon } from "../ui/icons";
import { CardIcon } from "../ui/catIcons";
import { Gain, HoldingRow, RefreshButton, fmtUpdated } from "./Invest";

/* ==========================================================================
   Accounts: balances, this-cycle change, and per-account actions.
   Investment accounts show market value and their holdings.
   ========================================================================== */

export function Accounts({ onAdd }: { onAdd: (d: Draft) => void }) {
  const data = useData();
  const [matching, setMatching] = React.useState<Account | null>(null);
  const [editing, setEditing] = React.useState<Account | "new" | null>(null);
  const [holding, setHolding] = React.useState<HoldingTarget | null>(null);
  const t = today();
  const accounts = activeAccounts(data);
  const archived = data.accounts.filter((a) => a.archived);
  // Ledger balances; investment accounts shown at market value
  const ledger = React.useMemo(() => balancesAt(data), [data]);
  const balances = React.useMemo(() => liveBalances(data, ledger), [data, ledger]);
  const invest = React.useMemo(() => accountValues(data, ledger), [data, ledger]);
  const cycle = currentCycle(data, t);
  const before = React.useMemo(() => valuedBalancesAt(data, addDays(cycle.start, -1)), [data, cycle.start]);
  const hasHoldings = data.settings.holdings.length > 0;

  return (
    <div className="screen">
      <header className="screen-header">
        <div>
          <p className="eyebrow">Total {rp(netWorth(balances, accounts))}</p>
          <h1 className="screen-title title">Accounts</h1>
        </div>
        <div className="header-actions">
          {hasHoldings && <RefreshButton />}
          <Button startIcon={<PlusIcon />} onClick={() => setEditing("new")}>
            Add
          </Button>
        </div>
      </header>

      {accounts.map((a) => {
        const bal = balances.get(a.id) ?? 0;
        const change = a.openedOn > cycle.start ? null : bal - (before.get(a.id) ?? 0);
        return (
          <Card key={a.id} className="account-card" style={{ "--acc": chartColor(a.color) } as React.CSSProperties}>
            <div className="account-top">
              <span className="account-badge" aria-hidden="true">
                {a.name.slice(0, 1)}
              </span>
              <div className="account-id">
                <h2 className="title">{a.name}</h2>
                <p className="card-sub">
                  {ROLE_LABEL[a.role]}
                  {a.id === data.settings.salaryAccountId ? " · salary lands here" : ""}
                </p>
              </div>
            </div>
            {a.role === "investment" ? (
              <InvestBody value={invest.get(a.id)} onOpen={setHolding} />
            ) : a.role === "credit" ? (
              <p className="account-balance">
                {bal < 0 ? rp(-bal) : rp(0)}
                <span className="budget-unit">{bal < 0 ? " owed" : " owed: all paid"}</span>
              </p>
            ) : (
              <p className="account-balance">{rp(bal)}</p>
            )}
            {change !== null && (
              <p className="card-sub">
                <Money value={change} sign flow={change > 0 ? "in" : undefined} /> this cycle
              </p>
            )}
            <div className="account-actions">
              {a.role === "investment" ? (
                <>
                  <Button variant="solid" startIcon={<PlusIcon />} onClick={() => setHolding({ accountId: a.id })}>
                    Add holding
                  </Button>
                  <Button startIcon={<ArrowDownIcon />} onClick={() => onAdd({ type: "transfer", accountId: data.settings.salaryAccountId, toAccountId: a.id, date: t })}>
                    Top up
                  </Button>
                </>
              ) : (
                <Button startIcon={<ScaleIcon />} onClick={() => setMatching(a)}>
                  {a.role === "credit" ? "Match statement" : "Match balance"}
                </Button>
              )}
              {a.role === "credit" && bal < 0 && (
                <Button
                  variant="solid"
                  startIcon={<CardIcon />}
                  onClick={() => onAdd({ type: "transfer", amount: -bal, accountId: data.settings.salaryAccountId, toAccountId: a.id, tag: "card-payment", date: t })}
                >
                  Pay card
                </Button>
              )}
              {a.role === "cash" && bal > 0 && (
                <Button
                  startIcon={<CashIcon />}
                  onClick={() => onAdd({ type: "expense", accountId: a.id, amount: bal, categoryId: "cash", tag: "cash-spent", date: t })}
                >
                  Cash spent
                </Button>
              )}
              <Button variant="ghost" startIcon={<PencilIcon />} onClick={() => setEditing(a)} aria-label={`Edit ${a.name}`}>
                Edit
              </Button>
            </div>
          </Card>
        );
      })}

      {archived.length > 0 && (
        <section className="archived">
          <h2 className="section-label">Archived</h2>
          <ul className="plain-list">
            {archived.map((a) => (
              <li key={a.id}>
                <button type="button" className="link-row" onClick={() => setEditing(a)}>
                  {a.name} <span className="card-sub">{rp(balances.get(a.id) ?? 0)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <p className="hint screen-hint">
        <strong>Match balance</strong> fixes drift: type what your bank app shows and Kas adds one adjustment. <strong>Cash spent</strong> turns what's left in your
        wallet into one expense, so you don't have to log every snack. Credit card spending counts the day you buy; paying the card is just a transfer.
      </p>
      <p className="hint screen-hint">
        <strong>Investments:</strong> top up Ajaib or Binance with a transfer (that's saving, not spending), then add what you hold. Kas fetches prices whenever
        you're online and only ever sends the ticker, never your amounts.
      </p>

      <MatchBalanceDialog account={matching} onClose={() => setMatching(null)} />
      <AccountDialog account={editing} onClose={() => setEditing(null)} />
      <HoldingDialog target={holding} onClose={() => setHolding(null)} />
    </div>
  );
}

/** Investment account: market value, what you put in, and each holding. */
function InvestBody({ value: v, onOpen }: { value?: AccountValue; onOpen: (t: HoldingTarget) => void }) {
  if (!v) return null;
  const basis = basisOf(v);
  return (
    <>
      <p className="account-balance">{rp(v.value)}</p>
      <p className="card-sub">
        {v.holdings.length === 0 ? (
          <>Put in {rp(v.invested)}. Add a holding to see what it's worth.</>
        ) : (
          <>
            {/* No profit until at least one price is known: "Rp 0 (0%)" would be made up */}
            {basis && v.unpriced < v.holdings.length && (
              <>
                {basis.label} {rp(basis.amount)} · <Gain value={v.value - basis.amount} pct={(v.value - basis.amount) / basis.amount} /> ·{" "}
              </>
            )}
            {v.pricedAt !== null ? <>prices {fmtUpdated(v.pricedAt)}</> : "no prices yet"}
          </>
        )}
      </p>
      {v.holdings.length > 0 && (
        <ul className="txn-list">
          {v.holdings.map((hv) => (
            <HoldingRow key={hv.holding.id} hv={hv} onOpen={() => onOpen(hv.holding)} />
          ))}
        </ul>
      )}
      {v.unpriced > 0 && (
        <p className="card-sub">{v.unpriced === 1 ? "1 holding is counted at cost until its price loads." : `${v.unpriced} holdings are counted at cost until their prices load.`}</p>
      )}
    </>
  );
}
