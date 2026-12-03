import * as React from "react";
import { Button, DownloadIcon, Field, Input, PlusIcon, Switch } from "../../ds";
import { exportCSV, exportJSON, readBackup, type ImportPreview } from "../data/backup";
import { isPersisted, requestPersistence } from "../data/db";
import { activeAccounts } from "../data/ledger";
import { eraseAll, replaceData, updateSettings, useData } from "../data/store";
import type { Bill, Settings as S } from "../data/types";
import { applyUpdate, checkForUpdate, isIOS, isStandalone, promptInstall, useCanInstall, useUpdateReady } from "../pwa";
import { BillDialog, ConfirmDialog, ImportConfirmDialog } from "../sheets/Dialogs";
import { CategoryTile } from "../ui/catIcons";
import { rp } from "../lib/format";
import { DEFAULT_PRICE_SERVER } from "../data/prices";
import { Card, CardHeader, MoneyInput, Segmented, Select } from "../ui/parts";
import { RefreshIcon, UploadIcon } from "../ui/icons";
import { toast } from "../ui/toast";

declare const __APP_VERSION__: string;

/* ==========================================================================
   Settings: payday routine, look & feel, backup, storage.
   ========================================================================== */

export function Settings() {
  const data = useData();
  const s = data.settings;
  const accounts = activeAccounts(data);
  const [preview, setPreview] = React.useState<ImportPreview | null>(null);
  const [erasing, setErasing] = React.useState(false);
  const [editingBill, setEditingBill] = React.useState<Bill | "new" | null>(null);
  const [persisted, setPersisted] = React.useState<boolean | null>(null);
  const fileRef = React.useRef<HTMLInputElement>(null);
  const updateReady = useUpdateReady();
  const canInstall = useCanInstall();

  React.useEffect(() => {
    isPersisted().then(setPersisted);
  }, []);

  const pt = s.paydayTransfer;
  const setPt = (patch: Partial<NonNullable<S["paydayTransfer"]>>) =>
    updateSettings({ paydayTransfer: { amount: pt?.amount ?? 0, fromId: pt?.fromId ?? s.salaryAccountId, toId: pt?.toId ?? "mandiri", ...patch } });

  return (
    <div className="screen">
      <header className="screen-header">
        <h1 className="screen-title title">Settings</h1>
      </header>

      <Card>
        <CardHeader title="Payday" sub="If it falls on a weekend, Kas expects it the Friday before." />
        <div className="stack">
          <Field label="Payday (day of the month)">
            <Input
              type="number"
              inputMode="numeric"
              min={1}
              max={31}
              value={s.paydayDay}
              onChange={(e) => {
                const n = Math.round(Number(e.currentTarget.value));
                if (n >= 1 && n <= 31) updateSettings({ paydayDay: n });
              }}
            />
          </Field>
          <Select label="Salary lands in" value={s.salaryAccountId} onChange={(e) => updateSettings({ salaryAccountId: e.currentTarget.value })}>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </Select>
          <Switch
            label="Pay-yourself-first transfer"
            description="After salary, Kas prompts you to move a fixed amount to savings."
            checked={!!pt}
            onCheckedChange={(on) => updateSettings({ paydayTransfer: on ? { amount: 0, fromId: s.salaryAccountId, toId: accounts.find((a) => a.role === "savings")?.id ?? accounts[1]?.id ?? s.salaryAccountId } : null })}
            labelPosition="start"
          />
          {pt && (
            <>
              <Field label="Amount">
                <MoneyInput value={pt.amount} onValueChange={(v) => setPt({ amount: v })} />
              </Field>
              <div className="form-row">
                <Select label="From" value={pt.fromId} onChange={(e) => setPt({ fromId: e.currentTarget.value })}>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </Select>
                <Select label="To" value={pt.toId} onChange={(e) => setPt({ toId: e.currentTarget.value })}>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </Select>
              </div>
            </>
          )}
        </div>
      </Card>

      <Card>
        <CardHeader
          title="Payday bills"
          sub={
            <>
              {rp(s.bills.reduce((sum, b) => sum + b.amount, 0))} per cycle
              {s.bills.some((b) => b.amount === 0) && ` + ${s.bills.filter((b) => b.amount === 0).length} without an amount yet`}
            </>
          }
          aside={
            <Button startIcon={<PlusIcon />} onClick={() => setEditingBill("new")}>
              Add
            </Button>
          }
        />
        {s.bills.length === 0 ? (
          <p className="hint">No fixed bills. Add rent, subscriptions or anything you pay every payday.</p>
        ) : (
          <ul className="bill-list settings-bills">
            {s.bills.map((b) => (
              <li key={b.id}>
                <button type="button" className="bill-row" onClick={() => setEditingBill(b)} aria-label={`Edit ${b.name}`}>
                  <CategoryTile id={b.categoryId} size="sm" />
                  <span className="bill-main">
                    <span className="bill-name">{b.name}</span>
                    <span className="txn-sub">
                      {data.categories.find((c) => c.id === b.categoryId)?.name} · {data.accounts.find((a) => a.id === b.accountId)?.name}
                    </span>
                  </span>
                  <span className="bill-amount" data-unset={b.amount === 0 ? "" : undefined}>
                    {b.amount ? rp(b.amount) : "No amount"}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <PriceServerCard />

      <Card>
        <CardHeader title="Look & feel" />
        <div className="stack">
          <div className="setting-row">
            <span className="field-label">Theme</span>
            <Segmented
              label="Theme"
              value={s.theme}
              onChange={(theme) => updateSettings({ theme })}
              options={[
                { value: "system", label: "Auto" },
                { value: "light", label: "Light" },
                { value: "dark", label: "Dark" },
              ]}
            />
          </div>
          <Switch
            label="Sound-effect bursts"
            description="ドン! when you save, キラッ! on payday. Always off when your phone asks for reduced motion."
            checked={s.sfx}
            onCheckedChange={(sfx) => updateSettings({ sfx })}
            labelPosition="start"
          />
        </div>
      </Card>

      <Card id="backup">
        <CardHeader
          title="Backup"
          sub={s.lastExportAt ? `Last backup ${new Date(s.lastExportAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}` : "Never backed up"}
        />
        <p className="hint">Your data lives only on this phone. Clearing the browser or uninstalling deletes it, so save a backup file somewhere safe (Google Drive, email to yourself).</p>
        <div className="button-stack">
          <Button
            variant="solid"
            size="lg"
            startIcon={<DownloadIcon />}
            onClick={() => {
              exportJSON(data);
              updateSettings({ lastExportAt: Date.now() });
              toast("Backup saved to your downloads");
            }}
          >
            Export backup (JSON)
          </Button>
          <Button size="lg" startIcon={<DownloadIcon />} onClick={() => exportCSV(data)} disabled={data.txns.length === 0}>
            Export spreadsheet (CSV)
          </Button>
          <Button size="lg" startIcon={<UploadIcon />} onClick={() => fileRef.current?.click()}>
            Restore from backup
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={async (e) => {
              const file = e.currentTarget.files?.[0];
              e.currentTarget.value = "";
              if (!file) return;
              try {
                setPreview(await readBackup(file));
              } catch (err) {
                toast((err as Error).message);
              }
            }}
          />
        </div>
      </Card>

      <Card>
        <CardHeader title="App" sub={`Version ${__APP_VERSION__}`} />
        <div className="stack">
          <p className="hint">
            Storage:{" "}
            {persisted === null ? "checking…" : persisted ? "protected from automatic cleanup." : "the browser may clear it when space runs low. Installing Kas to your home screen helps."}
          </p>
          {persisted === false && (
            <Button size="lg" onClick={async () => setPersisted(await requestPersistence())}>
              Ask to keep my data
            </Button>
          )}
          {!isStandalone() && canInstall && (
            <Button size="lg" variant="solid" onClick={promptInstall}>
              Install Kas
            </Button>
          )}
          {!isStandalone() && !canInstall && isIOS() && <p className="hint">To install: tap Share, then “Add to Home Screen”.</p>}
          {updateReady ? (
            <Button size="lg" variant="solid" startIcon={<RefreshIcon />} onClick={applyUpdate}>
              Update now
            </Button>
          ) : (
            <Button
              size="lg"
              startIcon={<RefreshIcon />}
              onClick={async () => {
                // A failed check means no connection, not "up to date"
                const found = navigator.onLine ? await checkForUpdate().catch(() => null) : null;
                if (found === null) toast("No internet connection. Kas works offline; check again when you're online.");
                else if (!found) toast("You're on the latest version");
              }}
            >
              Check for update
            </Button>
          )}
        </div>
      </Card>

      <Card className="danger-zone">
        <CardHeader title="Danger zone" />
        <Button size="lg" className="danger-text" onClick={() => setErasing(true)}>
          Erase all data
        </Button>
      </Card>

      <BillDialog bill={editingBill} onClose={() => setEditingBill(null)} />
      <ImportConfirmDialog
        preview={preview}
        onClose={() => setPreview(null)}
        onConfirm={async () => {
          if (!preview) return;
          try {
            await replaceData(preview.data);
            toast(`Restored ${preview.txns} transactions`);
          } catch {
            toast("Restore failed. Your current data wasn't changed.");
          }
        }}
      />
      <ConfirmDialog
        open={erasing}
        title="Erase everything?"
        confirmLabel="Erase all data"
        onClose={() => setErasing(false)}
        onConfirm={async () => {
          await eraseAll();
          toast("All data erased");
        }}
      >
        Every account, transaction and setting on this phone will be deleted. This can't be undone unless you have a backup file.
      </ConfirmDialog>
    </div>
  );
}

/* --------------------------------------------------------------------------
   Investments: where stock prices come from
   -------------------------------------------------------------------------- */

function PriceServerCard() {
  const data = useData();
  const saved = data.settings.priceServer ?? "";
  const [url, setUrl] = React.useState(saved);
  const [testing, setTesting] = React.useState(false);
  const effective = url.trim() || DEFAULT_PRICE_SERVER;

  const save = () => {
    const v = url.trim().replace(/\/+$/, "");
    if (v !== saved) updateSettings({ priceServer: v || undefined });
  };

  return (
    <Card>
      <CardHeader title="Investments" sub="Crypto prices come straight from Binance. IDX stock prices go through your own small price server." />
      <div className="stack">
        <Field
          label="Stock price server"
          description={DEFAULT_PRICE_SERVER ? "Leave empty to use the built-in one." : "The address of your Cloudflare Worker (the worker folder in the Kas repo)."}
        >
          <Input
            type="url"
            inputMode="url"
            value={url}
            onChange={(e) => setUrl(e.currentTarget.value)}
            onBlur={save}
            placeholder={DEFAULT_PRICE_SERVER || "https://kas-prices.yourname.workers.dev"}
            autoComplete="off"
            spellCheck={false}
          />
        </Field>
        <div className="button-stack">
          <Button
            size="lg"
            disabled={!effective || testing}
            onClick={async () => {
              save();
              setTesting(true);
              try {
                const res = await fetch(`${effective.replace(/\/+$/, "")}/quotes?s=BBCA.JK`, { signal: AbortSignal.timeout(12_000), cache: "no-store" });
                const j = (await res.json()) as { quotes?: Record<string, { price: number }> };
                const p = j.quotes?.["BBCA.JK"]?.price;
                toast(p ? `Working: BBCA is ${rp(p)}` : "The server answered, but without a price.");
              } catch {
                toast(navigator.onLine ? "Couldn't reach that server. Check the address." : "You're offline.");
              } finally {
                setTesting(false);
              }
            }}
          >
            {testing ? "Testing…" : "Test"}
          </Button>
        </div>
        <p className="hint">Only ticker symbols are sent, never how much you hold.</p>
      </div>
    </Card>
  );
}
