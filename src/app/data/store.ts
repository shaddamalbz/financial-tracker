import { useSyncExternalStore } from "react";
import * as db from "./db";
import { CATEGORY_MIGRATION, DATA_VERSION, DEFAULT_CATEGORIES, defaultAccounts, defaultInvestmentAccounts, emptyData } from "./defaults";
import type { Account, AppData, Bill, Holding, Settings, Txn } from "./types";
import { snapshot } from "./invest";
import { fetchQuotes, type FetchResult } from "./prices";
import { today } from "../lib/dates";

/* The app's single source of truth: AppData in memory, mirrored to
   IndexedDB. Components read it with useData(); every change goes through
   the actions below, which update memory first (the UI never waits on
   disk) and then write the changed record. */

let state: AppData = emptyData();
let ready = false;
const listeners = new Set<() => void>();

function emit() {
  for (const l of listeners) l();
}

function set(next: AppData) {
  state = next;
  emit();
}

/** Writes are fire-and-forget for the UI, but failures must not be silent. */
function persist(p: Promise<unknown>) {
  p.catch((err) => {
    console.error("[kas] save failed", err);
    window.dispatchEvent(new CustomEvent("kas:save-error"));
  });
}

/* Bring any stored or imported dataset up to the current shape:
   - categories are defined by the app (always the current list, in order)
   - old category ids on transactions are renamed (food → meals …)
   - settings added in later versions (bills) get their defaults */
function normalize(data: AppData): { data: AppData; changed: boolean } {
  let changed = false;
  const known = new Set(DEFAULT_CATEGORIES.map((c) => c.id));
  const txns = data.txns.map((t) => {
    if (!t.categoryId || known.has(t.categoryId)) return t;
    changed = true;
    return { ...t, categoryId: CATEGORY_MIGRATION[t.categoryId] ?? "other" };
  });
  const sameCategories =
    data.categories.length === DEFAULT_CATEGORIES.length &&
    DEFAULT_CATEGORIES.every((c, i) => data.categories[i]?.id === c.id && data.categories[i]?.name === c.name);
  if (!sameCategories) changed = true;
  const defaults = emptyData().settings;
  const settings = { ...defaults, ...data.settings };
  if (!Array.isArray(data.settings.bills)) {
    settings.bills = defaults.bills;
    changed = true;
  }
  let accounts = data.accounts;
  // Read the STORED version: the merged settings already carry the default (current) one
  const stored = data.settings.dataVersion ?? 1;
  if (stored < 2) {
    // v2: credit card. Add the account and move the subscriptions onto it.
    if (!accounts.some((a) => a.role === "credit")) {
      const cc = defaultAccounts().find((a) => a.role === "credit")!;
      accounts = [...accounts, { ...cc, order: accounts.length }];
    }
    const ccId = accounts.find((a) => a.role === "credit")!.id;
    settings.bills = settings.bills.map((b) => (["netflix", "claude", "chatgpt"].includes(b.id) ? { ...b, accountId: ccId } : b));
  }
  if (stored < 3 && !accounts.some((a) => a.role === "investment")) {
    // v3: investments. Ajaib and Binance, starting empty.
    const order = accounts.reduce((m, a) => Math.max(m, a.order + 1), 0);
    accounts = [...accounts, ...defaultInvestmentAccounts(today(), order)];
  }
  if (stored < DATA_VERSION) {
    settings.dataVersion = DATA_VERSION;
    changed = true;
  }
  return { data: { ...data, accounts, txns, categories: DEFAULT_CATEGORIES, settings }, changed };
}

export async function init() {
  try {
    const loaded = await db.loadAll();
    if (loaded) {
      const { data, changed } = normalize(loaded);
      state = data;
      if (changed) persist(db.replaceAll(data));
    }
  } finally {
    ready = true;
    emit();
  }
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useData(): AppData {
  return useSyncExternalStore(subscribe, () => state);
}

export function useReady(): boolean {
  return useSyncExternalStore(subscribe, () => ready);
}

export const getData = () => state;

export const newId = () => crypto.randomUUID();

/* ---- Transactions ---- */

export function saveTxn(input: Omit<Txn, "id" | "createdAt" | "updatedAt"> & { id?: string }) {
  const now = Date.now();
  const existing = input.id ? state.txns.find((t) => t.id === input.id) : undefined;
  const txn: Txn = existing
    ? { ...existing, ...input, id: existing.id, updatedAt: now }
    : { ...input, id: newId(), createdAt: now, updatedAt: now };
  const txns = existing ? state.txns.map((t) => (t.id === txn.id ? txn : t)) : [...state.txns, txn];
  set({ ...state, txns });
  persist(db.put("txns", txn));
  void db.requestPersistence();
  return txn;
}

export function deleteTxn(id: string) {
  const txn = state.txns.find((t) => t.id === id);
  set({ ...state, txns: state.txns.filter((t) => t.id !== id) });
  persist(db.remove("txns", id));
  return txn;
}

/** Undo for delete: put the exact record back. */
export function restoreTxn(txn: Txn) {
  set({ ...state, txns: [...state.txns, txn] });
  persist(db.put("txns", txn));
}

/* ---- Accounts ---- */

export function saveAccount(account: Account) {
  const exists = state.accounts.some((a) => a.id === account.id);
  const accounts = exists ? state.accounts.map((a) => (a.id === account.id ? account : a)) : [...state.accounts, account];
  set({ ...state, accounts });
  persist(db.put("accounts", account));
}

/* ---- Settings ---- */

export function updateSettings(patch: Partial<Settings>) {
  const settings = { ...state.settings, ...patch };
  set({ ...state, settings });
  persist(db.putSettings(settings));
}

/* ---- Payday bills ---- */

export function saveBill(bill: Bill) {
  const bills = state.settings.bills.some((b) => b.id === bill.id)
    ? state.settings.bills.map((b) => (b.id === bill.id ? bill : b))
    : [...state.settings.bills, bill];
  updateSettings({ bills });
}

export function removeBill(id: string) {
  updateSettings({ bills: state.settings.bills.filter((b) => b.id !== id) });
}

/** Pay a bill as an expense tagged to it. Remembers the amount if the bill had none. */
export function payBill(bill: Bill, amount = bill.amount, date: string) {
  const txn = saveTxn({ type: "expense", amount, accountId: bill.accountId, categoryId: bill.categoryId, note: bill.name, date, tag: "bill", billId: bill.id });
  if (bill.amount === 0 && amount > 0) saveBill({ ...bill, amount });
  return txn;
}

/* ---- Investments ---- */

/** Record today's market value of every investment account (one per day). */
function withSnapshot(patch: Partial<Settings>): Partial<Settings> {
  const next = { ...state, settings: { ...state.settings, ...patch } };
  const snap = snapshot(next, today());
  const valuations = next.settings.valuations.filter((v) => v.date !== snap.date);
  if (Object.keys(snap.accounts).length) valuations.push(snap);
  return { ...patch, valuations };
}

export function saveHolding(input: Omit<Holding, "updatedAt">) {
  const h: Holding = { ...input, symbol: input.symbol.trim(), updatedAt: Date.now() };
  const list = state.settings.holdings;
  const holdings = list.some((x) => x.id === h.id) ? list.map((x) => (x.id === h.id ? h : x)) : [...list, h];
  updateSettings(withSnapshot({ holdings }));
  return h;
}

export function removeHolding(id: string) {
  const h = state.settings.holdings.find((x) => x.id === id);
  updateSettings(withSnapshot({ holdings: state.settings.holdings.filter((x) => x.id !== id) }));
  return h;
}

let inflight: Promise<FetchResult> | null = null;

/** Fetch current prices for every holding. Safe to call often: concurrent calls share one fetch. */
export function refreshPrices(): Promise<FetchResult> {
  inflight ??= fetchQuotes(state.settings.holdings, state.settings.priceServer)
    .then((res) => {
      if (Object.keys(res.quotes).length) updateSettings(withSnapshot({ quotes: { ...state.settings.quotes, ...res.quotes } }));
      return res;
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

/* ---- Whole dataset ---- */

/** First-run setup: accounts with starting balances + settings, in one go. */
export function completeOnboarding(accounts: Account[], settings: Settings) {
  const next: AppData = { ...state, accounts, settings: { ...settings, onboarded: true } };
  set(next);
  persist(db.replaceAll(next));
  void db.requestPersistence();
}

export async function replaceData(input: AppData) {
  const { data } = normalize(input);
  await db.replaceAll(data);
  set(data);
}

export async function eraseAll() {
  await db.replaceAll(null);
  set(emptyData());
}
