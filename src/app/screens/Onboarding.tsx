import * as React from "react";
import { Button, Field, Input } from "../../ds";
import { readBackup, type ImportPreview } from "../data/backup";
import { defaultAccounts, defaultSettings } from "../data/defaults";
import { completeOnboarding, replaceData } from "../data/store";
import { today } from "../lib/dates";
import { rp } from "../lib/format";
import { ImportConfirmDialog } from "../sheets/Dialogs";
import { MoneyInput } from "../ui/parts";
import { toast } from "../ui/toast";
import { burst } from "../../theme/mangaFx";

/* First run: starting balances + the payday routine, on one screen. */

export function Onboarding() {
  const [bca, setBca] = React.useState(0);
  const [mandiri, setMandiri] = React.useState(0);
  const [cash, setCash] = React.useState(0);
  const [card, setCard] = React.useState(0);
  const [payday, setPayday] = React.useState(25);
  const [transfer, setTransfer] = React.useState(0);
  const [preview, setPreview] = React.useState<ImportPreview | null>(null);
  const fileRef = React.useRef<HTMLInputElement>(null);

  function start(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const on = today();
    const balances: Record<string, number> = { bca, mandiri, cash, cc: -card };
    const accounts = defaultAccounts().map((a) => ({ ...a, openingBalance: balances[a.id] ?? 0, openedOn: on }));
    const settings = { ...defaultSettings(), paydayDay: payday, paydayTransfer: transfer > 0 ? { amount: transfer, fromId: "bca", toId: "mandiri" } : null };
    burst(e.currentTarget.querySelector("[type=submit]"), "income");
    // Let the burst land before the screen swaps
    setTimeout(() => completeOnboarding(accounts, settings), 450);
  }

  return (
    <div className="onboarding">
      <div className="hero card onboarding-hero">
        <p className="hero-label">ようこそ · Welcome to</p>
        <h1 className="onboarding-title">Kas</h1>
        <p>Watch your money grow, payday to payday. Everything stays on this phone, even offline.</p>
      </div>

      <form className="card stack onboarding-form" onSubmit={start}>
        <h2 className="title">What's in your accounts right now?</h2>
        <Field label="BCA" description="Where your salary lands">
          <MoneyInput value={bca} onValueChange={setBca} size="lg" />
        </Field>
        <Field label="Mandiri" description="Your savings buffer">
          <MoneyInput value={mandiri} onValueChange={setMandiri} size="lg" />
        </Field>
        <Field label="Cash in wallet" optional>
          <MoneyInput value={cash} onValueChange={setCash} size="lg" />
        </Field>
        <Field label="Credit card: what you owe now" optional description="Netflix, Claude and ChatGPT go on the card. Kas reminds you to pay it on payday.">
          <MoneyInput value={card} onValueChange={setCard} size="lg" />
        </Field>
        <p className="hint">Net worth: {rp(bca + mandiri + cash - card)}. Ajaib and Binance are set up in Accounts afterwards.</p>

        <h2 className="title">Your payday routine</h2>
        <Field label="Payday (day of the month)" description="On a weekend, Kas expects it the Friday before.">
          <Input type="number" inputMode="numeric" min={1} max={31} value={payday} onChange={(e) => setPayday(Math.min(31, Math.max(1, Math.round(Number(e.currentTarget.value)) || 1)))} />
        </Field>
        <Field label="Move to Mandiri every payday" description="Kas reminds you right after salary. Leave empty to skip.">
          <MoneyInput value={transfer} onValueChange={setTransfer} />
        </Field>

        <p className="hint">
          Your payday bills are set up too: rent, room electricity, parents' electricity and internet, your brother, Netflix, Claude, ChatGPT (on the card) and bank admin. Fill in
          the missing amounts in Settings → Payday bills, or the first time you pay them.
        </p>

        <Button type="submit" variant="solid" size="lg" className="start-btn">
          Start tracking
        </Button>
        <Button variant="ghost" size="lg" onClick={() => fileRef.current?.click()}>
          Restore from a backup instead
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
      </form>

      <ImportConfirmDialog
        preview={preview}
        onClose={() => setPreview(null)}
        onConfirm={async () => {
          if (!preview) return;
          await replaceData({ ...preview.data, settings: { ...preview.data.settings, onboarded: true } });
          toast(`Restored ${preview.txns} transactions`);
        }}
      />
    </div>
  );
}
