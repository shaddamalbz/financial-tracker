import * as React from "react";
import { Button, Dialog, DialogBody, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, Field, Input } from "../../ds";
import { SHARES_PER_LOT, USD_KEY, fmtPrice, fmtQty, fmtUsd, parseQty, valueHolding } from "../data/invest";
import { refreshPrices, removeHolding, saveHolding, useData } from "../data/store";
import type { Holding, HoldingKind } from "../data/types";
import { rp } from "../lib/format";
import { MoneyInput, Segmented, Select } from "../ui/parts";
import { toast } from "../ui/toast";

/* --------------------------------------------------------------------------
   Add / edit a holding: what you own, copied from Ajaib or Binance.
   Kas never logs in anywhere; it only looks up the price of the ticker.
   -------------------------------------------------------------------------- */

/** An existing holding, or where to add a new one. */
export type HoldingTarget = Holding | { accountId: string };

export function HoldingDialog({ target, onClose }: { target: HoldingTarget | null; onClose: () => void }) {
  return (
    <Dialog open={target !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="sm" placement="bottom">
        {target && <HoldingForm target={target} onDone={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

const TICKER: Record<Exclude<HoldingKind, "other">, RegExp> = {
  idx: /^[A-Z][A-Z0-9-]{1,9}$/,
  us: /^[A-Z][A-Z0-9.-]{0,9}$/,
  crypto: /^[A-Z0-9]{2,12}$/,
};

function HoldingForm({ target, onDone }: { target: HoldingTarget; onDone: () => void }) {
  const data = useData();
  const existing = "id" in target ? target : undefined;
  const investAccounts = data.accounts.filter((a) => a.role === "investment" && (!a.archived || a.id === target.accountId));
  const [accountId, setAccountId] = React.useState(target.accountId);
  const account = data.accounts.find((a) => a.id === accountId);
  const guess: HoldingKind = /binance|crypto|indodax|tokocrypto|pintu/i.test(account?.name ?? "") ? "crypto" : "idx";
  const [kind, setKind] = React.useState<HoldingKind>(existing?.kind ?? guess);
  const [symbol, setSymbol] = React.useState(existing?.symbol ?? "");
  const [lots, setLots] = React.useState(existing?.kind === "idx" ? existing.quantity : 0);
  const [coins, setCoins] = React.useState(existing?.kind === "crypto" ? fmtQty(existing.quantity).replace(/\./g, "") : "");
  const [avg, setAvg] = React.useState(existing && (existing.kind === "idx" || existing.kind === "crypto") ? Math.round(existing.avgPrice) : 0);
  // US stocks: fractional shares and a dollar average, typed as text ("0,5", "187.42")
  const [shares, setShares] = React.useState(existing?.kind === "us" ? fmtQty(existing.quantity).replace(/\./g, "") : "");
  const [avgUsd, setAvgUsd] = React.useState(existing?.kind === "us" && existing.avgPrice ? String(existing.avgPrice).replace(".", ",") : "");
  const [paidIdr, setPaidIdr] = React.useState(existing?.kind === "us" ? (existing.costIdr ?? 0) : 0);
  const [worth, setWorth] = React.useState(existing?.kind === "other" ? (existing.manualValue ?? 0) : 0);
  const [putIn, setPutIn] = React.useState(existing?.kind === "other" ? existing.avgPrice : 0);

  const sym = symbol.trim().toUpperCase();
  const quantity = kind === "idx" ? lots : kind === "us" ? parseQty(shares) : kind === "crypto" ? parseQty(coins) : 1;
  const valid = kind === "other" ? sym.length > 0 && worth > 0 : TICKER[kind].test(sym) && quantity > 0;

  const draft: Holding = {
    id: existing?.id ?? crypto.randomUUID(),
    accountId,
    kind,
    symbol: kind === "other" ? symbol.trim() : sym,
    quantity,
    avgPrice: kind === "other" ? putIn : kind === "us" ? parseQty(avgUsd) : avg,
    manualValue: kind === "other" ? worth : undefined,
    costIdr: kind === "us" && paidIdr > 0 ? paidIdr : undefined,
    updatedAt: 0,
  };
  const preview = valueHolding(draft, data.settings.quotes);
  const usdRate = data.settings.quotes[USD_KEY]?.price;

  const save = () => {
    if (!valid) return;
    const h = saveHolding(draft);
    toast(existing ? `${h.symbol} saved` : `${h.symbol} added`);
    onDone();
    if (h.kind !== "other") {
      void refreshPrices().then((r) => {
        if (r.offline) toast(`${h.symbol} saved. Its price loads when you're back online.`, { duration: 5000 });
        else if (r.errors.length) toast(r.errors[0], { duration: 5000 });
      });
    }
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <DialogHeader>
        <DialogTitle>{existing ? `Edit ${existing.symbol}` : "Add holding"}</DialogTitle>
        <DialogDescription>Copy it from {account?.name ?? "your app"}. Kas only looks up the price, never logs in.</DialogDescription>
      </DialogHeader>
      <DialogBody className="stack">
        <Segmented
          label="Kind"
          value={kind}
          onChange={setKind}
          options={[
            { value: "idx", label: "IDX" },
            { value: "us", label: "US" },
            { value: "crypto", label: "Crypto" },
            { value: "other", label: "Other" },
          ]}
        />
        {investAccounts.length > 1 && (
          <Select label="Held in" value={accountId} onChange={(e) => setAccountId(e.currentTarget.value)}>
            {investAccounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </Select>
        )}

        {kind === "idx" && (
          <>
            <Field label="Ticker" description="The 4-letter IDX code, like BBCA or TLKM.">
              <Input
                value={symbol}
                onChange={(e) => setSymbol(e.currentTarget.value.toUpperCase().replace(/[^A-Z0-9-]/g, ""))}
                placeholder="BBCA"
                maxLength={10}
                autoCapitalize="characters"
                autoComplete="off"
                spellCheck={false}
                data-autofocus={existing ? undefined : ""}
              />
            </Field>
            <Field label="Lots" description={lots > 0 ? `${fmtQty(lots * SHARES_PER_LOT)} shares` : `1 lot = ${SHARES_PER_LOT} shares`}>
              <MoneyInput value={lots} onValueChange={setLots} unit={null} />
            </Field>
            <Field label="Average price per share" description="Ajaib shows it as “Harga rata-rata”.">
              <MoneyInput value={avg} onValueChange={setAvg} />
            </Field>
          </>
        )}

        {kind === "us" && (
          <>
            <Field label="Ticker" description="The US symbol, like AAPL, NVDA or VOO.">
              <Input
                value={symbol}
                onChange={(e) => setSymbol(e.currentTarget.value.toUpperCase().replace(/[^A-Z0-9.-]/g, ""))}
                placeholder="AAPL"
                maxLength={10}
                autoCapitalize="characters"
                autoComplete="off"
                spellCheck={false}
                data-autofocus={existing ? undefined : ""}
              />
            </Field>
            <Field label="Shares" description="Fractions are fine, like 0,25. Use a comma or a dot for decimals.">
              <Input value={shares} onChange={(e) => setShares(e.currentTarget.value.replace(/[^0-9.,]/g, ""))} inputMode="decimal" placeholder="0,5" autoComplete="off" />
            </Field>
            <Field label="Average price per share (USD, optional)" description="In dollars, as Ajaib shows it. Profit is converted at today's rate.">
              <Input
                value={avgUsd}
                onChange={(e) => setAvgUsd(e.currentTarget.value.replace(/[^0-9.,]/g, ""))}
                inputMode="decimal"
                placeholder="187,42"
                autoComplete="off"
                start={<span className="input-prefix">$</span>}
              />
            </Field>
            <Field label="Total paid in Rupiah (optional)" description="What left your bank for these shares. Lets Kas show how much of your profit is the dollar's move.">
              <MoneyInput value={paidIdr} onValueChange={setPaidIdr} />
            </Field>
          </>
        )}

        {kind === "crypto" && (
          <>
            <Field label="Coin" description="The symbol on Binance, like BTC, ETH or USDT.">
              <Input
                value={symbol}
                onChange={(e) => setSymbol(e.currentTarget.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
                placeholder="BTC"
                maxLength={12}
                autoCapitalize="characters"
                autoComplete="off"
                spellCheck={false}
                data-autofocus={existing ? undefined : ""}
              />
            </Field>
            <Field label="Amount" description="Exactly as your wallet shows it. Use a comma or a dot for decimals.">
              <Input value={coins} onChange={(e) => setCoins(e.currentTarget.value.replace(/[^0-9.,]/g, ""))} inputMode="decimal" placeholder="0,00001" autoComplete="off" />
            </Field>
            <Field label="Average buy price per coin (optional)" description="In Rupiah. Leave it empty and Kas shows the value only, without profit.">
              <MoneyInput value={avg} onValueChange={setAvg} />
            </Field>
          </>
        )}

        {kind === "other" && (
          <>
            <Field label="Name" description="Mutual fund, cash waiting in the account, gold…">
              <Input value={symbol} onChange={(e) => setSymbol(e.currentTarget.value)} placeholder="Reksa dana pasar uang" maxLength={40} data-autofocus={existing ? undefined : ""} />
            </Field>
            <Field label="Worth now" description="No price feed for this one: update it when you check.">
              <MoneyInput value={worth} onValueChange={setWorth} />
            </Field>
            <Field label="Put in (optional)" description="What you paid in total, to show profit.">
              <MoneyInput value={putIn} onValueChange={setPutIn} />
            </Field>
          </>
        )}

        {kind !== "other" && valid && (
          <p className="hint">
            {preview.price !== null ? (
              <>
                {sym} is{" "}
                <strong>
                  {kind === "us" && usdRate ? `${fmtUsd(preview.price / usdRate)} (${fmtPrice(preview.price)} at Rp ${fmtQty(Math.round(usdRate))}/$)` : fmtPrice(preview.price)}
                </strong>{" "}
                now, so this is worth <strong>{rp(preview.value ?? 0)}</strong>
                {preview.gain !== null && (
                  <>
                    {" "}
                    ({rp(preview.gain, { sign: true })} on {rp(preview.cost)} paid)
                  </>
                )}
                .
                {preview.fxGain != null && preview.stockGain != null && (
                  <>
                    {" "}
                    Of that, <strong>{rp(preview.stockGain, { sign: true })}</strong> is the stock and <strong>{rp(preview.fxGain, { sign: true })}</strong> is the dollar's move.
                  </>
                )}
                {kind === "us" && preview.fxGain == null && preview.gain !== null && <> Add what you paid in Rupiah to include the dollar's move.</>}
              </>
            ) : (
              <>Kas looks up the {sym} price when you save (needs internet).</>
            )}
          </p>
        )}
      </DialogBody>
      <DialogFooter>
        {existing && (
          <Button
            size="lg"
            variant="ghost"
            className="danger-text"
            onClick={() => {
              const h = removeHolding(existing.id);
              if (h) toast(`${h.symbol} removed`, { action: { label: "Undo", run: () => saveHolding(h) } });
              onDone();
            }}
          >
            Remove
          </Button>
        )}
        <DialogClose>
          <Button size="lg">Cancel</Button>
        </DialogClose>
        <Button type="submit" variant="solid" size="lg" disabled={!valid}>
          {existing ? "Save" : "Add"}
        </Button>
      </DialogFooter>
    </form>
  );
}
