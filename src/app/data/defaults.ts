import type { Account, AppData, Bill, Category, Settings } from "./types";
import { today } from "../lib/dates";

/* Built around how the money actually goes: daily life first (shown first
   in the picker), then the fixed bills paid once a cycle. */
export const DEFAULT_CATEGORIES: Category[] = [
  { id: "meals", name: "Meals", kind: "expense", group: "daily" },
  { id: "snacks", name: "Snacks & drinks", kind: "expense", group: "daily" },
  { id: "groceries", name: "Groceries & toiletries", kind: "expense", group: "daily" },
  { id: "laundry", name: "Laundry", kind: "expense", group: "daily" },
  { id: "dates", name: "Dates & going out", kind: "expense", group: "daily" },
  { id: "transport", name: "Transport", kind: "expense", group: "daily" },
  { id: "shopping", name: "Shopping", kind: "expense", group: "daily" },
  { id: "health", name: "Health & dental", kind: "expense", group: "daily" },
  { id: "household", name: "Home items & repairs", kind: "expense", group: "daily" },
  { id: "cash", name: "Cash spending", kind: "expense", group: "daily" },
  { id: "home", name: "Rent & room", kind: "expense", group: "bill" },
  { id: "parents", name: "Parents' house", kind: "expense", group: "bill" },
  { id: "family", name: "Family support", kind: "expense", group: "bill" },
  { id: "subscriptions", name: "Subscriptions", kind: "expense", group: "bill" },
  { id: "fees", name: "Admin & bank fees", kind: "expense", group: "bill" },
  { id: "other", name: "Other", kind: "expense", group: "daily" },
  { id: "salary", name: "Salary", kind: "income" },
  { id: "bonus", name: "Bonus", kind: "income" },
  { id: "reimbursement", name: "Reimbursement", kind: "income" },
  { id: "income-other", name: "Other income", kind: "income" },
];

export const DATA_VERSION = 3;

/** Old category ids (v0.1) → current ones, applied on load and on import. */
export const CATEGORY_MIGRATION: Record<string, string> = {
  food: "meals",
  fun: "dates",
  bills: "other",
};

/** Your fixed payday bills. No amounts in the code (the repo is public):
 *  each is asked the first time you pay it, or set in Settings → Payday bills. */
export function defaultBills(): Bill[] {
  return [
    { id: "rent", name: "Rent", amount: 0, categoryId: "home", accountId: "bca" },
    { id: "room-electricity", name: "Room electricity", amount: 0, categoryId: "home", accountId: "bca" },
    { id: "parents-electricity", name: "Parents' electricity", amount: 0, categoryId: "parents", accountId: "bca" },
    { id: "parents-internet", name: "Parents' internet", amount: 0, categoryId: "parents", accountId: "bca" },
    { id: "brother", name: "Brother", amount: 0, categoryId: "family", accountId: "bca" },
    { id: "netflix", name: "Netflix", amount: 0, categoryId: "subscriptions", accountId: "cc" },
    { id: "claude", name: "Claude", amount: 0, categoryId: "subscriptions", accountId: "cc" },
    { id: "chatgpt", name: "ChatGPT", amount: 0, categoryId: "subscriptions", accountId: "cc" },
    { id: "bca-admin", name: "BCA monthly admin", amount: 0, categoryId: "fees", accountId: "bca" },
    { id: "mandiri-admin", name: "Mandiri monthly admin", amount: 0, categoryId: "fees", accountId: "mandiri" },
  ];
}

export function defaultAccounts(): Account[] {
  const on = today();
  return [
    { id: "bca", name: "BCA", role: "spending", openingBalance: 0, openedOn: on, color: 0, order: 0 },
    { id: "mandiri", name: "Mandiri", role: "savings", openingBalance: 0, openedOn: on, color: 1, order: 1 },
    { id: "cash", name: "Cash", role: "cash", openingBalance: 0, openedOn: on, color: 2, order: 2 },
    { id: "cc", name: "Credit card", role: "credit", openingBalance: 0, openedOn: on, color: 4, order: 3 },
    ...defaultInvestmentAccounts(on, 4),
  ];
}

/** Ajaib (stocks) and Binance (crypto). Starting balance = money put in so far. */
export function defaultInvestmentAccounts(on: string, order: number): Account[] {
  return [
    { id: "ajaib", name: "Ajaib", role: "investment", openingBalance: 0, openedOn: on, color: 5, order },
    { id: "binance", name: "Binance", role: "investment", openingBalance: 0, openedOn: on, color: 6, order: order + 1 },
  ];
}

export function defaultSettings(): Settings {
  return {
    paydayDay: 25,
    salaryAccountId: "bca",
    salaryAmount: 0,
    paydayTransfer: { amount: 0, fromId: "bca", toId: "mandiri" },
    bills: defaultBills(),
    theme: "system",
    sfx: true,
    lastExportAt: null,
    onboarded: false,
    holdings: [],
    quotes: {},
    valuations: [],
    dataVersion: DATA_VERSION,
  };
}

export function emptyData(): AppData {
  return { accounts: defaultAccounts(), txns: [], categories: DEFAULT_CATEGORIES, settings: defaultSettings() };
}

export const ROLE_LABEL = {
  spending: "Spending",
  savings: "Savings",
  cash: "Cash",
  investment: "Investment",
  credit: "Credit card",
} as const;
