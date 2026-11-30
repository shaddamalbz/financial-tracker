import type { Account, AppData, Bill, ISODate, Settings, Txn } from "./types";
import { addDays, daysBetween, fromISO, toISO, today } from "../lib/dates";

/* ==========================================================================
   Ledger: every number on screen is derived here from the raw records.
   Nothing derived is ever stored, so an edit anywhere is reflected
   everywhere and an import can never leave stale totals behind.
   ========================================================================== */

/* --------------------------------------------------------------------------
   Balance effects
   - expense:  −amount on the account
   - income:   +amount
   - transfer: −(amount + fee) on the source, +amount on the destination.
               Moving money is not spending; only the fee is.
   Admin fees are recorded two ways and always land in the "fees" category:
   the `fee` on an expense or transfer, or an expense in "fees" itself.
   - adjust:   ±amount ("match bank balance"), neither income nor spending
   -------------------------------------------------------------------------- */

export function effects(t: Txn): [accountId: string, delta: number][] {
  switch (t.type) {
    case "expense":
      // An admin fee (virtual account, payment gateway) leaves the same account
      return [[t.accountId, -(t.amount + (t.fee ?? 0))]];
    case "income":
      return [[t.accountId, t.amount]];
    case "adjust":
      return [[t.accountId, t.amount]];
    case "transfer":
      return [
        [t.accountId, -(t.amount + (t.fee ?? 0))],
        [t.toAccountId!, t.amount],
      ];
  }
}

const byDate = (a: Txn, b: Txn) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.createdAt - b.createdAt);

/** Transactions sorted oldest first (memoize the result per data snapshot). */
export const sortedTxns = (txns: Txn[]) => [...txns].sort(byDate);

/* An account's opening balance is its balance at the START of `openedOn`.
   Transactions dated earlier are backfilled history, already inside that
   number, so the baseline subtracts them: balance(day) = baseline + Σ deltas
   up to and including that day. */
function baselines(accounts: Account[], txns: Txn[]) {
  const base = new Map(accounts.map((a) => [a.id, a.openingBalance]));
  const opened = new Map(accounts.map((a) => [a.id, a.openedOn]));
  for (const t of txns) {
    for (const [id, d] of effects(t)) {
      const on = opened.get(id);
      if (on !== undefined && t.date < on) base.set(id, (base.get(id) ?? 0) - d);
    }
  }
  return base;
}

/** Balance of every account at the end of `day` (default: today, all logged). */
export function balancesAt(data: AppData, day: ISODate = "9999-12-31"): Map<string, number> {
  const bal = baselines(data.accounts, data.txns);
  for (const t of data.txns) {
    if (t.date > day) continue;
    for (const [id, d] of effects(t)) bal.set(id, (bal.get(id) ?? 0) + d);
  }
  return bal;
}

export const activeAccounts = (data: AppData) =>
  data.accounts.filter((a) => !a.archived).sort((a, b) => a.order - b.order);

export function netWorth(balances: Map<string, number>, accounts: Account[]) {
  return accounts.reduce((sum, a) => sum + (balances.get(a.id) ?? 0), 0);
}

/** End-of-day balance per account for each day in [from, to]: one pass. */
export function dailyBalances(data: AppData, from: ISODate, to: ISODate) {
  const accounts = activeAccounts(data);
  const txns = sortedTxns(data.txns);
  const bal = baselines(data.accounts, data.txns);
  let i = 0;
  // Everything before the window
  while (i < txns.length && txns[i].date < from) {
    for (const [id, d] of effects(txns[i])) bal.set(id, (bal.get(id) ?? 0) + d);
    i++;
  }
  const rows: { date: ISODate; total: number; [accountId: string]: number | string }[] = [];
  for (let day = from; day <= to; day = addDays(day, 1)) {
    while (i < txns.length && txns[i].date <= day) {
      for (const [id, d] of effects(txns[i])) bal.set(id, (bal.get(id) ?? 0) + d);
      i++;
    }
    const row: (typeof rows)[number] = { date: day, total: 0 };
    for (const a of accounts) {
      const v = bal.get(a.id) ?? 0;
      row[a.id] = v;
      row.total += v;
    }
    rows.push(row);
  }
  return rows;
}

/* --------------------------------------------------------------------------
   Payday cycles
   A cycle runs from one payday to the day before the next. The expected
   payday is `paydayDay` (capped to the month's length), moved back to Friday
   when it lands on a weekend. When a salary is actually logged near an
   expected payday (12 days early to 6 days late, e.g. paid early before a
   holiday), the cycle starts on the real date instead.
   -------------------------------------------------------------------------- */

export function expectedPayday(year: number, month: number, day: number): ISODate {
  const last = new Date(year, month + 1, 0).getDate();
  const d = new Date(year, month, Math.min(day, last), 12);
  const dow = d.getDay();
  if (dow === 6) d.setDate(d.getDate() - 1); // Saturday → Friday
  if (dow === 0) d.setDate(d.getDate() - 2); // Sunday → Friday
  return toISO(d);
}

export interface Cycle {
  /** First day (inclusive) */
  start: ISODate;
  /** First day of the next cycle (exclusive) */
  end: ISODate;
  expected: ISODate;
  /** The logged salary that started it, if any */
  salary?: Txn;
}

const EARLY = 12;
const LATE = 6;

function startFor(year: number, month: number, settings: Settings, salaries: Txn[]) {
  const expected = expectedPayday(year, month, settings.paydayDay);
  const lo = addDays(expected, -EARLY);
  const hi = addDays(expected, LATE);
  const salary = salaries.find((t) => t.date >= lo && t.date <= hi);
  return { start: salary?.date ?? expected, expected, salary };
}

/** The last `count` cycles, oldest first; the final one contains `day`. */
export function cycles(data: AppData, count: number, day: ISODate = today()): Cycle[] {
  const salaries = sortedTxns(data.txns.filter((t) => t.tag === "salary"));
  const d = fromISO(day);
  // Walk months from next month backwards and keep cycles that start on/before `day`
  const starts: ReturnType<typeof startFor>[] = [];
  for (let k = 1; k >= -(count + 1); k--) {
    const m = new Date(d.getFullYear(), d.getMonth() + k, 1);
    starts.unshift(startFor(m.getFullYear(), m.getMonth(), data.settings, salaries));
  }
  const out: Cycle[] = [];
  for (let i = 0; i < starts.length - 1; i++) {
    const s = starts[i];
    if (s.start > day) break;
    out.push({ start: s.start, end: starts[i + 1].start, expected: s.expected, salary: s.salary });
  }
  // A cycle whose next payday is still in the future may have a stale "end" if
  // the next salary isn't logged yet; that's fine, it ends on the expected day.
  return out.filter((c) => c.start <= day).slice(-count);
}

export const currentCycle = (data: AppData, day: ISODate = today()) => cycles(data, 1, day)[0];

/* --------------------------------------------------------------------------
   Cycle stats
   -------------------------------------------------------------------------- */

export interface CycleStats {
  income: number;
  /** Expenses + every admin fee (on expenses and transfers) */
  spent: number;
  adjustments: number;
  /** Net worth change over the cycle: income − spent + adjustments */
  kept: number;
  /** "Pay yourself first" transfers tagged on payday */
  paydayMoved: number;
  /** Leftover swept out of the spending account before payday */
  swept: number;
  /** Money that left savings accounts: withdrawals, top-ups back, spending */
  fromSavings: number;
  /** Payday bills paid (part of spent) */
  billsPaid: number;
  /** Money claimed back (already taken off `spent`) */
  reimbursed: number;
  /** All admin & bank fees (part of spent): fee fields + "fees" expenses */
  adminFees: number;
  byCategory: Map<string, number>;
}

export function cycleStats(data: AppData, from: ISODate, toExclusive: ISODate): CycleStats {
  const role = new Map(data.accounts.map((a) => [a.id, a.role]));
  const s: CycleStats = { income: 0, spent: 0, adjustments: 0, kept: 0, paydayMoved: 0, swept: 0, fromSavings: 0, billsPaid: 0, reimbursed: 0, adminFees: 0, byCategory: new Map() };
  const addCat = (id: string, v: number) => s.byCategory.set(id, (s.byCategory.get(id) ?? 0) + v);
  const addFee = (fee: number) => {
    s.spent += fee;
    s.adminFees += fee;
    addCat("fees", fee);
  };
  const byId = new Map(data.txns.map((t) => [t.id, t]));
  for (const t of data.txns) {
    if (t.date < from || t.date >= toExclusive) continue;
    const fromSavings = role.get(t.accountId) === "savings";
    if (t.type === "income" && t.categoryId === "reimbursement") {
      // Getting money back for an expense makes that expense smaller; it isn't a raise.
      // It's counted in the cycle the money arrives (that's when your balance changes).
      const source = t.reimbursesId ? byId.get(t.reimbursesId) : undefined;
      s.spent -= t.amount;
      s.reimbursed += t.amount;
      addCat(source?.categoryId ?? "health", -t.amount);
    } else if (t.type === "income") s.income += t.amount;
    else if (t.type === "adjust") s.adjustments += t.amount;
    else if (t.type === "expense") {
      s.spent += t.amount;
      if (t.tag === "bill") s.billsPaid += t.amount;
      if (t.categoryId === "fees") s.adminFees += t.amount;
      addCat(t.categoryId ?? "other", t.amount);
      if (t.fee) addFee(t.fee);
      if (fromSavings) s.fromSavings += t.amount + (t.fee ?? 0);
    } else if (t.type === "transfer") {
      if (t.fee) addFee(t.fee);
      if (t.tag === "payday-transfer") s.paydayMoved += t.amount;
      if (t.tag === "sweep") s.swept += t.amount;
      if (fromSavings && role.get(t.toAccountId!) !== "savings") s.fromSavings += t.amount;
    }
  }
  s.kept = s.income - s.spent + s.adjustments;
  // A category can dip below zero when a reimbursement lands in a later cycle
  for (const [id, v] of s.byCategory) if (v <= 0) s.byCategory.delete(id);
  return s;
}

/* --------------------------------------------------------------------------
   Reimbursements: expenses marked claimable that haven't been paid back
   -------------------------------------------------------------------------- */

export function pendingReimbursements(data: AppData): Txn[] {
  const claimed = new Set(data.txns.filter((t) => t.reimbursesId).map((t) => t.reimbursesId));
  return data.txns.filter((t) => t.type === "expense" && t.reimbursable && !claimed.has(t.id)).sort((a, b) => (a.date < b.date ? -1 : 1));
}

/** Reimbursements received for one expense (can be partial). */
export const reimbursedFor = (data: AppData, expenseId: string) =>
  data.txns.filter((t) => t.reimbursesId === expenseId).reduce((sum, t) => sum + t.amount, 0);

/* --------------------------------------------------------------------------
   Payday routine: what the dashboard should prompt for right now
   -------------------------------------------------------------------------- */

export interface PaydayState {
  cycle: Cycle;
  /** Next expected payday (start of the next cycle) */
  nextPayday: ISODate;
  daysLeft: number;
  /** Payday has come but no salary is logged in this cycle */
  salaryDue: boolean;
  /** Salary logged, routine transfer not made yet this cycle */
  transferDue: boolean;
  /** Last days before payday with money left in the spending account */
  sweepDue: boolean;
  /** This cycle's payday bills and the payment that settled each, if any */
  bills: { bill: Bill; paid?: Txn }[];
  /** Unpaid bills with a known amount, from the spending account */
  billsLeft: number;
  /** Credit card(s) still owed this cycle, with no card payment made yet */
  cards: { account: Account; owed: number }[];
  /** Total of `cards`: set aside from the daily budget until paid */
  cardsOwed: number;
  spendingBalance: number;
  /** Spending balance minus a pending payday transfer and unpaid bills, per remaining day */
  dailyBudget: number;
}

export function paydayState(data: AppData, balances: Map<string, number>, day: ISODate = today()): PaydayState {
  const cycle = currentCycle(data, day);
  const nextPayday = cycle.end;
  const daysLeft = Math.max(1, daysBetween(day, nextPayday));
  const { settings } = data;
  const inCycle = (t: Txn) => t.date >= cycle.start && t.date < cycle.end;

  // An account set up mid-cycle already has this cycle's salary in its opening balance
  const openedOn = data.accounts.find((a) => a.id === settings.salaryAccountId)?.openedOn ?? day;
  // Set up after this cycle's payday: the starting balances already reflect
  // this cycle's salary, savings transfer, bills and card payment. Don't ask
  // for them again; the routine starts at the next payday.
  const setupCycle = openedOn > cycle.start;
  const salaryDue =
    !setupCycle &&
    settings.salarySkippedFor !== cycle.start &&
    !cycle.salary &&
    !data.txns.some((t) => t.tag === "salary" && inCycle(t));
  const pt = settings.paydayTransfer;
  const transferDone = data.txns.some((t) => t.tag === "payday-transfer" && inCycle(t));
  const transferDue = !setupCycle && !!pt && pt.amount > 0 && !salaryDue && !transferDone;

  const spendingBalance = balances.get(settings.salaryAccountId) ?? 0;
  const pending = transferDue && pt?.fromId === settings.salaryAccountId ? pt.amount : 0;

  const bills = setupCycle ? [] : settings.bills.map((bill) => ({ bill, paid: data.txns.find((t) => t.billId === bill.id && inCycle(t)) }));
  // Before salary there's nothing to pay them with yet, so they don't count against today's money
  const billsLeft = salaryDue
    ? 0
    : bills.filter((b) => !b.paid && b.bill.accountId === settings.salaryAccountId).reduce((sum, b) => sum + b.bill.amount, 0);
  // Credit cards: what you owe now gets paid from the salary account this cycle.
  // Once a payment is made this cycle, new charges wait for next payday.
  const cards = salaryDue || setupCycle
    ? []
    : data.accounts
        .filter((a) => a.role === "credit" && !a.archived)
        .map((account) => ({ account, owed: Math.max(0, -(balances.get(account.id) ?? 0)) }))
        .filter((c) => c.owed > 0 && !data.txns.some((t) => t.tag === "card-payment" && t.toAccountId === c.account.id && inCycle(t)));
  const cardsOwed = cards.reduce((sum, c) => sum + c.owed, 0);
  const available = Math.max(0, spendingBalance - pending - billsLeft - cardsOwed);
  const sweptAlready = data.txns.some((t) => t.tag === "sweep" && inCycle(t) && t.date >= addDays(nextPayday, -4));
  const sweepDue = daysLeft <= 3 && !salaryDue && available >= 10_000 && !sweptAlready;

  return {
    cycle,
    nextPayday,
    daysLeft,
    salaryDue,
    transferDue,
    sweepDue,
    bills,
    billsLeft,
    cards,
    cardsOwed,
    spendingBalance,
    dailyBudget: Math.floor(available / daysLeft),
  };
}
