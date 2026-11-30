/* Everything the app stores. Money is always whole Rupiah (integers), never
   floats. Dates are local calendar days as "YYYY-MM-DD" strings: a money
   tracker thinks in days, and strings sort and compare without time zones. */

export type ISODate = string;

/** What an account is for. Drives the dashboard, not the math. */
/** "credit": a credit card. Its balance is what you owe (negative); spending on it
 *  counts the day you buy, and paying the card off is a transfer. */
export type AccountRole = "spending" | "savings" | "cash" | "investment" | "credit";

export interface Account {
  id: string;
  name: string;
  role: AccountRole;
  /** Balance on `openedOn`, before any logged transaction. */
  openingBalance: number;
  openedOn: ISODate;
  /** Index into the chart palette, so each account keeps its color. */
  color: number;
  order: number;
  archived?: boolean;
}

export type TxnType = "expense" | "income" | "transfer" | "adjust";

/** Marks that give a transaction meaning beyond its type. */
export type TxnTag = "salary" | "payday-transfer" | "sweep" | "cash-spent" | "match-balance" | "bill" | "card-payment";

export interface Txn {
  id: string;
  type: TxnType;
  /** Always positive, except "adjust" which is signed (+ found, − missing). */
  amount: number;
  accountId: string;
  /** Transfers only: where the money went. */
  toAccountId?: string;
  /** Transfers only: bank fee, paid from `accountId` on top of `amount`. Counts as spending. */
  fee?: number;
  categoryId?: string;
  note?: string;
  date: ISODate;
  tag?: TxnTag;
  /** Payday bills only: which bill this payment settles. */
  billId?: string;
  /** Expenses only: can be claimed back (dental…). Stays "waiting" until a
   *  reimbursement points at it, or you mark it not covered (false). */
  reimbursable?: boolean;
  /** Reimbursement income only: the expense it pays back. */
  reimbursesId?: string;
  createdAt: number;
  updatedAt: number;
}

export interface Category {
  id: string;
  name: string;
  kind: "expense" | "income";
  /** "bill": usually paid once per cycle (rent, subscriptions). Listed after daily ones. */
  group?: "daily" | "bill";
}

/** A fixed cost paid every payday cycle: rent, parents' electricity, Netflix… */
export interface Bill {
  id: string;
  name: string;
  /** 0 = not set yet; asked for the first time it's paid, then remembered. */
  amount: number;
  categoryId: string;
  accountId: string;
}

/* --------------------------------------------------------------------------
   Investments (Ajaib, Binance). You type what you hold; Kas only fetches
   prices. An investment account's ledger balance is the money you put in
   (transfers in − out); its holdings say what that money is worth now.
   -------------------------------------------------------------------------- */

/** "idx": Indonesian stock, priced via the proxy. "us": US stock or ETF
 *  (Ajaib's US market), priced in dollars via the proxy and converted at
 *  today's USD/IDR rate. "crypto": priced via Binance.
 *  "other": anything without a price feed (mutual fund, cash waiting in the
 *  account, gold): you type its current value. */
export type HoldingKind = "idx" | "us" | "crypto" | "other";

export interface Holding {
  id: string;
  accountId: string;
  kind: HoldingKind;
  /** "BBCA", "BTC", or a free name for "other" */
  symbol: string;
  /** idx: lots (1 lot = 100 shares) · us: shares, fractions allowed (0.5) · crypto: coins (0.00001) · other: 1 */
  quantity: number;
  /** Average buy price per share / coin, in Rupiah; US stocks in US dollars, as
   *  Ajaib shows it (other: total put in, Rupiah). 0 = unknown. */
  avgPrice: number;
  /** "other" only: what it's worth now, typed by you */
  manualValue?: number;
  /** "us" only: total Rupiah you paid, so profit includes the dollar's move */
  costIdr?: number;
  updatedAt: number;
}

/** Last fetched price per share / coin in Rupiah. Key: "idx:BBCA", "crypto:BTC". */
export interface Quote {
  price: number;
  /** Previous close, for the day's change (stocks only) */
  prevClose?: number;
  /** When Kas fetched it (ms) */
  at: number;
}

/** One snapshot per day prices were refreshed, so the growth chart can show
 *  market value in the past instead of only the money put in. */
export interface Valuation {
  date: ISODate;
  /** accountId → market value and money put in at that moment */
  accounts: Record<string, { value: number; invested: number }>;
}

export interface Settings {
  /** Day of month the salary is due. Weekend → the Friday before. */
  paydayDay: number;
  /** Account the salary lands in. */
  salaryAccountId: string;
  /** Last salary amount, prefilled next payday. */
  salaryAmount: number;
  /** The routine "pay yourself first" transfer after salary. */
  paydayTransfer: { amount: number; fromId: string; toId: string } | null;
  /** Fixed bills to pay each cycle, in checklist order. */
  bills: Bill[];
  theme: "system" | "light" | "dark";
  /** Manga sound-effect bursts on save, payday, sweep. */
  sfx: boolean;
  lastExportAt: number | null;
  /** Cycle start whose salary prompt was dismissed ("already in my balance"). */
  salarySkippedFor?: ISODate;
  onboarded: boolean;
  holdings: Holding[];
  quotes: Record<string, Quote>;
  valuations: Valuation[];
  /** Stock-price proxy URL; empty = the built-in one */
  priceServer?: string;
  /** Data shape version, for one-time migrations. */
  dataVersion?: number;
}

export interface AppData {
  accounts: Account[];
  txns: Txn[];
  categories: Category[];
  settings: Settings;
}

/** The file format for export/import. Bump `version` on breaking changes. */
export interface BackupFile {
  app: "kas";
  version: 1;
  exportedAt: string;
  data: AppData;
}
