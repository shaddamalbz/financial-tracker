import type { AppData, BackupFile, Txn } from "./types";
import { today } from "../lib/dates";

/* Export / import. JSON is the real backup (round-trips everything);
   CSV is for opening in a spreadsheet and is export-only. */

function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportJSON(data: AppData) {
  const file: BackupFile = { app: "kas", version: 1, exportedAt: new Date().toISOString(), data };
  download(`kas-backup-${today()}.json`, JSON.stringify(file, null, 1), "application/json");
}

const csvCell = (v: unknown) => {
  const s = v == null ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function exportCSV(data: AppData) {
  const acc = new Map(data.accounts.map((a) => [a.id, a.name]));
  const cat = new Map(data.categories.map((c) => [c.id, c.name]));
  const rows = [...data.txns]
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.createdAt - b.createdAt))
    .map((t: Txn) => [
      t.date,
      t.type,
      t.amount,
      acc.get(t.accountId) ?? t.accountId,
      t.toAccountId ? (acc.get(t.toAccountId) ?? t.toAccountId) : "",
      t.fee ?? "",
      t.categoryId ? (cat.get(t.categoryId) ?? t.categoryId) : "",
      t.tag ?? "",
      t.note ?? "",
    ]);
  const head = ["date", "type", "amount", "account", "to_account", "admin_fee", "category", "tag", "note"];
  // BOM so Excel opens it as UTF-8 (emoji, "Rp" notes)
  const text = "﻿" + [head, ...rows].map((r) => r.map(csvCell).join(",")).join("\n");
  download(`kas-transactions-${today()}.csv`, text, "text/csv");
}

export interface ImportPreview {
  data: AppData;
  exportedAt: string;
  accounts: number;
  txns: number;
  from?: string;
  to?: string;
}

/** Parse and sanity-check a backup file. Throws a readable Error when it isn't one. */
export async function readBackup(file: File): Promise<ImportPreview> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(await file.text());
  } catch {
    throw new Error("This file isn't valid JSON.");
  }
  const f = parsed as Partial<BackupFile>;
  if (f?.app !== "kas" || !f.data) throw new Error("This isn't a Kas backup file.");
  if (f.version !== 1) throw new Error(`Backup version ${String(f.version)} isn't supported by this version of the app.`);
  const d = f.data;
  if (!Array.isArray(d.accounts) || !Array.isArray(d.txns) || !Array.isArray(d.categories) || typeof d.settings !== "object") {
    throw new Error("The backup is missing accounts, transactions or settings.");
  }
  const ids = new Set(d.accounts.map((a) => a.id));
  for (const t of d.txns) {
    if (typeof t.id !== "string" || typeof t.amount !== "number" || !Number.isFinite(t.amount) || typeof t.date !== "string") {
      throw new Error("Some transactions in the backup are damaged.");
    }
    if (!ids.has(t.accountId) || (t.type === "transfer" && !ids.has(t.toAccountId ?? ""))) {
      throw new Error("Some transactions point to accounts that aren't in the backup.");
    }
  }
  const dates = d.txns.map((t) => t.date).sort();
  return {
    data: d,
    exportedAt: f.exportedAt ?? "",
    accounts: d.accounts.length,
    txns: d.txns.length,
    from: dates[0],
    to: dates[dates.length - 1],
  };
}
