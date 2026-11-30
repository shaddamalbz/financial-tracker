import * as React from "react";
import { BarChart, Button, ChevronRightIcon, DonutChart, LineChart, chartColor } from "../../ds";
import { activeAccounts, balancesAt, cycleStats, cycles, dailyBalances, netWorth, paydayState, pendingReimbursements } from "../data/ledger";
import { saveTxn, updateSettings, useData } from "../data/store";
import { liveBalances, valueRows, valuedBalancesAt } from "../data/invest";
import { InvestCard } from "./Invest";
import type { AppData } from "../data/types";
import { addDays, daysBetween, fmtDay, fmtMonth, today } from "../lib/dates";
import { axisRp, percent, rp, rpShort } from "../lib/format";
import type { Draft } from "../sheets/TxnSheet";
import { Card, CardHeader, Money, Segmented } from "../ui/parts";
import { ArrowDownIcon, ArrowUpIcon, CashIcon, SwapIcon } from "../ui/icons";
import { TxnRow } from "./Activity";
import { BroomIcon, CardIcon, CategoryTile, IconTile, MoneyBackIcon, PiggyIcon, SalaryIcon, SaveIcon } from "../ui/catIcons";
import { BillsCard } from "./Bills";
import { toast } from "../ui/toast";
import { burst } from "../../theme/mangaFx";

/* ==========================================================================
   Dashboard: growth first, spending second.
   ========================================================================== */

export function Home({
  onAdd,
  onSeeAll,
  onBackup,
  onAccounts,
}: {
  onAdd: (d: Draft) => void;
  onSeeAll: () => void;
  onBackup: () => void;
  onAccounts: () => void;
}) {
  const data = useData();
  const t = today();
  const accounts = activeAccounts(data);
  const balances = React.useMemo(() => balancesAt(data), [data]);
  // Net worth counts investments at market value
  const valued = React.useMemo(() => liveBalances(data, balances), [data, balances]);
  const total = netWorth(valued, accounts);
  const pay = React.useMemo(() => paydayState(data, balances, t), [data, balances, t]);
  const { cycle } = pay;

  // Net worth at the end of the day before this cycle began
  const before = React.useMemo(() => netWorth(valuedBalancesAt(data, addDays(cycle.start, -1)), accounts), [data, cycle.start, accounts]);
  const sinceStart = total - before;
  const dayOf = daysBetween(cycle.start, t) + 1;
  const cycleLen = daysBetween(cycle.start, cycle.end);

  const salaryAcc = data.accounts.find((a) => a.id === data.settings.salaryAccountId);
  const pt = data.settings.paydayTransfer;
  const ptFrom = data.accounts.find((a) => a.id === pt?.fromId);
  const ptTo = data.accounts.find((a) => a.id === pt?.toId);
  const savings = accounts.find((a) => a.role === "savings");
  const cash = accounts.find((a) => a.role === "cash");
  const investments = accounts.filter((a) => a.role === "investment");

  const backupDue =
    data.txns.length > 0 && (data.settings.lastExportAt === null || Date.now() - data.settings.lastExportAt > 14 * 86_400_000);

  const recent = React.useMemo(
    () => [...data.txns].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.createdAt - a.createdAt)).slice(0, 4),
    [data.txns],
  );

  return (
    <div className="screen home">
      <header className="screen-header">
        <div>
          <p className="eyebrow">
            Cycle {fmtDay(cycle.start)} – {fmtDay(addDays(cycle.end, -1))} · day {dayOf} of {cycleLen}
          </p>
          <h1 className="screen-title title">Kas</h1>
        </div>
      </header>

      {/* Hero: net worth */}
      <section className="hero card" aria-labelledby="nw-label">
        <p id="nw-label" className="hero-label">
          Net worth
        </p>
        <p className="hero-value">{rp(total)}</p>
        <p className="hero-delta">
          <span className="delta-pill" data-dir={sinceStart >= 0 ? "up" : "down"}>
            {sinceStart >= 0 ? <ArrowUpIcon /> : <ArrowDownIcon />}
            {rp(Math.abs(sinceStart))}
          </span>{" "}
          since this cycle began
        </p>
        <ul className="hero-accounts">
          {accounts.map((a) => (
            <li key={a.id}>
              <span className="dot" style={{ background: chartColor(a.color) }} aria-hidden="true" />
              <span className="hero-acc-name">{a.name}</span>
              <span className="hero-acc-bal">{rpShort(valued.get(a.id) ?? 0)}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* Payday routine prompts */}
      {pay.salaryDue && salaryAcc && (
        <Card tone="accent" className="prompt">
          <IconTile icon={SalaryIcon} tone={3} size="lg" className="prompt-tile" />
          <div className="prompt-text">
            <h2 className="title">Payday!</h2>
            <p>Got your salary in {salaryAcc.name}? Log it to start the new cycle.</p>
          </div>
          <div className="prompt-actions">
            <Button
              variant="ghost"
              size="lg"
              onClick={() => {
                updateSettings({ salarySkippedFor: cycle.start });
                toast("OK, this cycle's salary is already counted");
              }}
            >
              Already in
            </Button>
            <Button
              variant="solid"
              size="lg"
              onClick={() => onAdd({ type: "income", categoryId: "salary", accountId: salaryAcc.id, amount: data.settings.salaryAmount, date: t })}
            >
              Log salary
            </Button>
          </div>
        </Card>
      )}

      {pay.transferDue && pt && ptFrom && ptTo && (
        <Card tone="accent" className="prompt">
          <IconTile icon={PiggyIcon} tone={1} size="lg" className="prompt-tile" />
          <div className="prompt-text">
            <h2 className="title">Pay yourself first</h2>
            <p>
              Move <strong>{rp(pt.amount)}</strong> from {ptFrom.name} to {ptTo.name}.
            </p>
          </div>
          <div className="prompt-actions">
            <Button
              variant="ghost"
              size="lg"
              onClick={() => onAdd({ type: "transfer", amount: pt.amount, accountId: pt.fromId, toAccountId: pt.toId, tag: "payday-transfer", date: t })}
            >
              Edit
            </Button>
            <Button
              variant="solid"
              size="lg"
              onClick={() => {
                saveTxn({ type: "transfer", amount: pt.amount, accountId: pt.fromId, toAccountId: pt.toId, tag: "payday-transfer", date: t });
                toast(`Moved ${rpShort(pt.amount)} to ${ptTo.name}`);
                // The prompt unmounts on save, so burst from the balances that just changed
                requestAnimationFrame(() => burst(document.querySelector(".hero-accounts"), "transfer"));
              }}
            >
              Move now
            </Button>
          </div>
        </Card>
      )}

      {salaryAcc &&
        pay.cards.map(({ account, owed }) => (
          <Card key={account.id} tone="accent" className="prompt">
            <IconTile icon={CardIcon} tone={5} size="lg" className="prompt-tile" />
            <div className="prompt-text">
              <h2 className="title">Pay {account.name.toLowerCase() === "credit card" ? "your credit card" : account.name}</h2>
              <p>
                You owe <strong>{rp(owed)}</strong>. Pay it from {salaryAcc.name} so nothing carries over.
              </p>
            </div>
            <div className="prompt-actions">
              <Button
                variant="ghost"
                size="lg"
                onClick={() => onAdd({ type: "transfer", amount: owed, accountId: salaryAcc.id, toAccountId: account.id, tag: "card-payment", date: t })}
              >
                Edit
              </Button>
              <Button
                variant="solid"
                size="lg"
                onClick={() => {
                  saveTxn({ type: "transfer", amount: owed, accountId: salaryAcc.id, toAccountId: account.id, tag: "card-payment", date: t });
                  toast(`Paid ${rpShort(owed)} to ${account.name}`);
                  requestAnimationFrame(() => burst(document.querySelector(".hero-accounts"), "transfer"));
                }}
              >
                Pay {rpShort(owed)}
              </Button>
            </div>
          </Card>
        ))}

      {!pay.salaryDue && pay.bills.length > 0 && <BillsCard pay={pay} onAdd={onAdd} />}

      <ReimburseCard data={data} onAdd={onAdd} />

      {pay.sweepDue && salaryAcc && savings && (
        <Card tone="accent" className="prompt">
          <IconTile icon={BroomIcon} tone={2} size="lg" className="prompt-tile" />
          <div className="prompt-text">
            <h2 className="title">Sweep the leftover</h2>
            <p>
              {pay.daysLeft === 1 ? "Payday is tomorrow." : `${pay.daysLeft} days to payday.`} {salaryAcc.name} still has{" "}
              <strong>{rp(pay.spendingBalance)}</strong>.
            </p>
          </div>
          <div className="prompt-actions sweep-actions">
            {investments.map((inv) => (
              <Button
                key={inv.id}
                variant="ghost"
                size="lg"
                onClick={() => onAdd({ type: "transfer", amount: pay.spendingBalance, accountId: salaryAcc.id, toAccountId: inv.id, tag: "sweep", date: t })}
              >
                To {inv.name}
              </Button>
            ))}
            <Button
              variant="solid"
              size="lg"
              onClick={() => onAdd({ type: "transfer", amount: pay.spendingBalance, accountId: salaryAcc.id, toAccountId: savings.id, tag: "sweep", date: t })}
            >
              To {savings.name}
            </Button>
          </div>
        </Card>
      )}

      {backupDue && (
        <Card className="prompt prompt-quiet">
          <IconTile icon={SaveIcon} tone={4} size="lg" className="prompt-tile" />
          <div className="prompt-text">
            <h2 className="title">Time for a backup</h2>
            <p>{data.settings.lastExportAt ? "Your last backup is over 2 weeks old." : "You haven't backed up yet."} Your data lives only on this phone.</p>
          </div>
          <Button size="lg" onClick={onBackup}>
            Back up
          </Button>
        </Card>
      )}

      {/* Quick actions */}
      <div className="quick" role="group" aria-label="Quick add">
        <button type="button" className="quick-btn" onClick={() => onAdd({ type: "expense" })}>
          <ArrowUpIcon size={22} />
          Expense
        </button>
        <button type="button" className="quick-btn" onClick={() => onAdd({ type: "income", categoryId: "income-other" })}>
          <ArrowDownIcon size={22} />
          Income
        </button>
        <button type="button" className="quick-btn" onClick={() => onAdd({ type: "transfer" })}>
          <SwapIcon size={22} />
          Transfer
        </button>
        {savings && cash && (
          <button type="button" className="quick-btn" onClick={() => onAdd({ type: "transfer", accountId: savings.id, toAccountId: cash.id, amount: 100_000 })}>
            <CashIcon size={22} />
            Withdraw
          </button>
        )}
      </div>

      {/* Daily budget */}
      {salaryAcc && !pay.salaryDue && (
        <Card className="budget">
          <p className="card-sub">{salaryAcc.name} daily budget</p>
          <p className="budget-value">
            {rp(pay.dailyBudget)}
            <span className="budget-unit"> / day</span>
          </p>
          <p className="card-sub">
            {rp(pay.spendingBalance)} for {pay.daysLeft} {pay.daysLeft === 1 ? "day" : "days"} until payday ({fmtDay(pay.nextPayday)})
            {setAside(pay.transferDue && pt ? pt.amount : 0, pay.billsLeft, pay.cardsOwed)}.
          </p>
        </Card>
      )}

      <GrowthCard data={data} />
      <InvestCard data={data} onSetUp={onAccounts} />
      <KeptCard data={data} />
      <CategoryCard data={data} start={cycle.start} end={cycle.end} />

      <Card>
        <CardHeader
          title="Recent"
          aside={
            data.txns.length > 0 && (
              <Button variant="ghost" endIcon={<ChevronRightIcon />} onClick={onSeeAll}>
                See all
              </Button>
            )
          }
        />
        {recent.length === 0 ? (
          <p className="card-sub">Nothing logged yet. Tap + to add your first expense.</p>
        ) : (
          <ul className="txn-list">
            {recent.map((tx) => (
              <TxnRow key={tx.id} txn={tx} data={data} onOpen={() => onAdd(tx)} showDate />
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

/* --------------------------------------------------------------------------
   Growth: net worth over time, per account
   -------------------------------------------------------------------------- */

function GrowthCard({ data }: { data: AppData }) {
  const [range, setRange] = React.useState<"cycles" | "days">("cycles");
  const accounts = activeAccounts(data);
  const t = today();

  const rows = React.useMemo(() => {
    if (range === "days") {
      const from = addDays(t, -89);
      return valueRows(data, dailyBalances(data, from, t)).map((r) => ({ ...r, label: r.date }));
    }
    // One point per cycle: the balance just before each payday (the low point,
    // so it shows what you really kept), plus today.
    const cs = cycles(data, 12, t);
    const earliest = accounts.reduce((m, a) => (a.openedOn < m ? a.openedOn : m), t);
    const points = cs.map((c) => addDays(c.start, -1)).filter((d) => d >= addDays(earliest, -1));
    points.push(t);
    return points.map((d) => {
      const b = valuedBalancesAt(data, d);
      const row: Record<string, number | string> = { label: d, total: netWorth(b, accounts) };
      for (const a of accounts) row[a.id] = b.get(a.id) ?? 0;
      return row;
    });
  }, [data, range, t, accounts]);

  const first = Number(rows[0]?.total ?? 0);
  const last = Number(rows[rows.length - 1]?.total ?? 0);
  const growth = last - first;

  return (
    <Card>
      <CardHeader
        title="Growth"
        sub={
          rows.length > 1 ? (
            <>
              <Money value={growth} sign flow={growth > 0 ? "in" : undefined} /> {range === "days" ? "in 90 days" : `over ${rows.length - 1} ${rows.length === 2 ? "cycle" : "cycles"}`}
            </>
          ) : (
            "Builds up as cycles pass"
          )
        }
      />
      <Segmented
        label="Range"
        size="sm"
        value={range}
        onChange={setRange}
        options={[
          { value: "cycles", label: "Before each payday" },
          { value: "days", label: "Daily, 90 days" },
        ]}
      />
      {rows.length < 2 ? (
        <p className="card-sub chart-empty">The chart starts after your first payday with Kas.</p>
      ) : (
        <LineChart
          aria-label="Net worth over time by account"
          data={rows}
          x="label"
          xLabel="Date"
          height={200}
          series={[{ key: "total", label: "Total", color: "var(--ink)" }, ...accounts.map((a) => ({ key: a.id, label: a.name, color: chartColor(a.color) }))]}
          formatValue={(v) => rp(v)}
          formatAxis={axisRp}
          formatX={(v) => (range === "days" ? fmtDay(String(v)) : String(v) === t ? "Now" : fmtMonth(addDays(String(v), 1)))}
        />
      )}
    </Card>
  );
}

/* --------------------------------------------------------------------------
   Kept per cycle: income vs spending, and where the money went
   -------------------------------------------------------------------------- */

function KeptCard({ data }: { data: AppData }) {
  const t = today();
  // Only cycles since the first account was set up: earlier ones are empty noise
  const cs = React.useMemo(() => {
    const earliest = data.accounts.reduce((m, a) => (a.openedOn < m ? a.openedOn : m), t);
    const all = cycles(data, 6, t);
    const kept = all.filter((c) => c.end > earliest);
    return kept.length ? kept : all.slice(-1);
  }, [data, t]);
  const stats = React.useMemo(() => cs.map((c) => ({ c, s: cycleStats(data, c.start, c.end) })), [cs, data]);
  const cur = stats[stats.length - 1].s;
  const prev = stats.length > 1 ? stats[stats.length - 2].s : null;
  const rate = cur.income > 0 ? cur.kept / cur.income : null;
  const rows = stats.map(({ c, s }) => ({ label: fmtMonth(c.expected), income: s.income, spent: s.spent }));
  const savings = data.accounts.find((a) => a.role === "savings");

  return (
    <Card>
      <CardHeader title="Kept this cycle" sub={rate !== null ? `${percent(Math.max(0, rate))} of income so far` : "Income minus spending"} />
      <p className="kept-value">
        <Money value={cur.kept} sign flow={cur.kept > 0 ? "in" : undefined} />
      </p>
      <dl className="facts">
        <div>
          <dt>Income</dt>
          <dd>{rp(cur.income)}</dd>
        </div>
        <div>
          <dt>Spent</dt>
          <dd>{rp(cur.spent)}</dd>
        </div>
        <div>
          <dt>Moved to savings on payday</dt>
          <dd>{rp(cur.paydayMoved)}</dd>
        </div>
        {cur.adminFees > 0 && (
          <div>
            <dt>Admin & bank fees</dt>
            <dd>{rp(cur.adminFees)}</dd>
          </div>
        )}
        <div>
          <dt>Payday bills paid</dt>
          <dd>{rp(cur.billsPaid)}</dd>
        </div>
        <div>
          <dt>Leftover swept</dt>
          <dd>{rp(cur.swept)}</dd>
        </div>
        <div>
          <dt>Taken out of {savings?.name ?? "savings"}</dt>
          <dd>
            {rp(cur.fromSavings)}
            {prev && (
              <span className="fact-note" data-good={cur.fromSavings <= prev.fromSavings ? "" : undefined}>
                {" "}
                vs {rpShort(prev.fromSavings)} last cycle
              </span>
            )}
          </dd>
        </div>
        {cur.reimbursed > 0 && (
          <div>
            <dt>Reimbursed (taken off spending)</dt>
            <dd>{rp(cur.reimbursed)}</dd>
          </div>
        )}
        {cur.adjustments !== 0 && (
          <div>
            <dt>Balance adjustments</dt>
            <dd>{rp(cur.adjustments, { sign: true })}</dd>
          </div>
        )}
      </dl>
      {rows.length > 1 && (
        <BarChart
          aria-label="Income and spending per payday cycle"
          data={rows}
          x="label"
          xLabel="Cycle"
          height={160}
          series={[
            { key: "income", label: "Income", color: "var(--money-in)" },
            { key: "spent", label: "Spent", color: "var(--accent)" },
          ]}
          formatValue={(v) => rp(v)}
          formatAxis={axisRp}
        />
      )}
    </Card>
  );
}

/* --------------------------------------------------------------------------
   Spending by category, this cycle
   -------------------------------------------------------------------------- */

function CategoryCard({ data, start, end }: { data: AppData; start: string; end: string }) {
  const s = React.useMemo(() => cycleStats(data, start, end), [data, start, end]);
  const cats = new Map(data.categories.map((c) => [c.id, c]));
  const sorted = [...s.byCategory.entries()].sort((a, b) => b[1] - a[1]);
  const top = sorted.slice(0, 4).map(([id, v]) => ({ name: cats.get(id)?.name ?? id, value: v }));
  const rest = sorted.slice(4).reduce((sum, [, v]) => sum + v, 0);
  if (rest > 0) top.push({ name: "Other", value: rest });

  return (
    <Card>
      <CardHeader title="Spending" sub="By category, this cycle" />
      {top.length === 0 ? (
        <p className="card-sub">No spending this cycle yet.</p>
      ) : (
        <DonutChart
          aria-label="Spending by category this cycle"
          data={top}
          category="name"
          value="value"
          size={180}
          centerLabel="Spent"
          formatValue={(v) => rp(v)}
          formatCompact={(v) => rpShort(v)}
        />
      )}
    </Card>
  );
}

/** ", after setting aside Rp 1 jt for the savings transfer and Rp 500 rb for unpaid bills" */
function setAside(transfer: number, bills: number, card: number) {
  const parts = [
    transfer > 0 && `${rpShort(transfer)} for the savings transfer`,
    bills > 0 && `${rpShort(bills)} for unpaid bills`,
    card > 0 && `${rpShort(card)} for the credit card`,
  ].filter(Boolean);
  return parts.length ? `, after setting aside ${parts.join(" and ")}` : "";
}


/* --------------------------------------------------------------------------
   Waiting for reimbursement: claimable expenses not paid back yet
   -------------------------------------------------------------------------- */

function ReimburseCard({ data, onAdd }: { data: AppData; onAdd: (d: Draft) => void }) {
  const waiting = React.useMemo(() => pendingReimbursements(data), [data]);
  if (waiting.length === 0) return null;
  const total = waiting.reduce((sum, t) => sum + t.amount, 0);
  const cat = (id?: string) => data.categories.find((c) => c.id === id)?.name ?? "Expense";
  const salaryId = data.settings.salaryAccountId;

  return (
    <Card className="reimburse">
      <div className="bills-head">
        <IconTile icon={MoneyBackIcon} tone={3} size="lg" className="prompt-tile" />
        <div className="bills-head-text">
          <h2 className="title">Waiting for reimbursement</h2>
          <p className="card-sub">
            {waiting.length} {waiting.length === 1 ? "claim" : "claims"} · {rp(total)}
          </p>
        </div>
      </div>
      <ul className="bill-list">
        {waiting.map((t) => (
          <li key={t.id} className="claim">
            <button type="button" className="bill-row claim-row" onClick={() => onAdd(t)} aria-label={`Edit ${t.note || cat(t.categoryId)}`}>
              <CategoryTile id={t.categoryId} size="sm" />
              <span className="bill-main">
                <span className="bill-name">{t.note || cat(t.categoryId)}</span>
                <span className="txn-sub">{fmtDay(t.date)} · {data.accounts.find((a) => a.id === t.accountId)?.name}</span>
              </span>
              <span className="bill-amount">{rp(t.amount)}</span>
            </button>
            <div className="claim-actions">
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  saveTxn({ ...t, reimbursable: false });
                  toast("Marked not covered: it stays as spending", { action: { label: "Undo", run: () => saveTxn({ ...t, reimbursable: true }) } });
                }}
              >
                Not covered
              </Button>
              <Button
                size="sm"
                variant="solid"
                onClick={() =>
                  onAdd({ type: "income", categoryId: "reimbursement", amount: t.amount, accountId: salaryId, reimbursesId: t.id, note: `Reimbursed: ${t.note || cat(t.categoryId)}`, date: today() })
                }
              >
                Got it
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}
