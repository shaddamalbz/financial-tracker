import type { Account, AppData, Category, Settings, Txn } from "./types";

/* IndexedDB, hand-rolled (it's ~60 lines, no library needed).
   One object store per collection, keyed by id, plus "meta" for settings.
   The whole dataset is loaded into memory at startup: a few years of
   personal transactions is a few MB at most, and in-memory math keeps the
   dashboard instant. Writes go straight through, one record at a time. */

const DB_NAME = "kas";
const DB_VERSION = 1;
type StoreName = "accounts" | "txns" | "categories" | "meta";

let dbPromise: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const name of ["accounts", "txns", "categories"] as const) {
        if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains("meta")) db.createObjectStore("meta");
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function done(tx: IDBTransaction) {
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

function all<T>(store: IDBObjectStore) {
  return new Promise<T[]>((resolve, reject) => {
    const req = store.getAll();
    req.onsuccess = () => resolve(req.result as T[]);
    req.onerror = () => reject(req.error);
  });
}

/** Returns null when nothing was ever saved (first launch). */
export async function loadAll(): Promise<AppData | null> {
  const db = await open();
  const tx = db.transaction(["accounts", "txns", "categories", "meta"], "readonly");
  const [accounts, txns, categories, settings] = await Promise.all([
    all<Account>(tx.objectStore("accounts")),
    all<Txn>(tx.objectStore("txns")),
    all<Category>(tx.objectStore("categories")),
    new Promise<Settings | undefined>((resolve, reject) => {
      const req = tx.objectStore("meta").get("settings");
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    }),
  ]);
  if (!settings) return null;
  return { accounts, txns, categories, settings };
}

export async function put(store: "accounts" | "txns" | "categories", record: Account | Txn | Category) {
  const db = await open();
  const tx = db.transaction(store, "readwrite");
  tx.objectStore(store).put(record);
  return done(tx);
}

export async function putMany(store: "accounts" | "txns", records: (Account | Txn)[]) {
  const db = await open();
  const tx = db.transaction(store, "readwrite");
  for (const r of records) tx.objectStore(store).put(r);
  return done(tx);
}

export async function remove(store: "accounts" | "txns", id: string) {
  const db = await open();
  const tx = db.transaction(store, "readwrite");
  tx.objectStore(store).delete(id);
  return done(tx);
}

export async function putSettings(settings: Settings) {
  const db = await open();
  const tx = db.transaction("meta", "readwrite");
  tx.objectStore("meta").put(settings, "settings");
  return done(tx);
}

/** Import / erase: swap everything in one transaction, so it's all or nothing. */
export async function replaceAll(data: AppData | null) {
  const db = await open();
  const names: StoreName[] = ["accounts", "txns", "categories", "meta"];
  const tx = db.transaction(names, "readwrite");
  for (const n of names) tx.objectStore(n).clear();
  if (data) {
    for (const a of data.accounts) tx.objectStore("accounts").put(a);
    for (const t of data.txns) tx.objectStore("txns").put(t);
    for (const c of data.categories) tx.objectStore("categories").put(c);
    tx.objectStore("meta").put(data.settings, "settings");
  }
  return done(tx);
}

/** Ask the browser not to evict our data under storage pressure. */
export async function requestPersistence(): Promise<boolean> {
  if (!navigator.storage?.persist) return false;
  if (await navigator.storage.persisted()) return true;
  return navigator.storage.persist();
}

export async function isPersisted(): Promise<boolean> {
  return (await navigator.storage?.persisted?.()) ?? false;
}
