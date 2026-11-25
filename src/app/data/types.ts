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
