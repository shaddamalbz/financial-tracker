import * as React from "react";
import {
  Button,
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  Input,
  Switch,
} from "../../ds";
import { ROLE_LABEL } from "../data/defaults";
import { balancesAt } from "../data/ledger";
import { removeBill, saveAccount, saveBill, saveTxn, useData } from "../data/store";
import type { Account, AccountRole, Bill } from "../data/types";
import type { ImportPreview } from "../data/backup";
import { fmtDay, today } from "../lib/dates";
import { rp } from "../lib/format";
import { MoneyInput, Select } from "../ui/parts";
import { toast } from "../ui/toast";

/* --------------------------------------------------------------------------
   Match bank balance: type the number your bank app shows; the difference
   becomes one adjustment, so the app stays true without logging everything.
   -------------------------------------------------------------------------- */

export function MatchBalanceDialog({ account, onClose }: { account: Account | null; onClose: () => void }) {
  return (
    <Dialog open={!!account} onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="sm">{account && <MatchForm account={account} onDone={onClose} />}</DialogContent>
    </Dialog>
  );
}

function MatchForm({ account, onDone }: { account: Account; onDone: () => void }) {
  const data = useData();
  const current = balancesAt(data).get(account.id) ?? 0;
  const [real, setReal] = React.useState(current);
  const diff = real - current;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (diff !== 0) {
          saveTxn({ type: "adjust", amount: diff, accountId: account.id, date: today(), tag: "match-balance", note: "Matched to bank app" });
          toast(`${account.name} matched: ${rp(diff, { sign: true })}`);
        }
        onDone();
      }}
    >
      <DialogHeader>
        <DialogTitle>Match {account.name} balance</DialogTitle>
        <DialogDescription>
          {account.role === "credit"
            ? "Type how much you owe right now, as a negative number (for example -1.250.000)."
            : `Type the balance your ${account.role === "cash" ? "wallet has" : "bank app shows"} right now.`}
        </DialogDescription>
      </DialogHeader>
      <DialogBody>
        <Field label="Real balance">
          <MoneyInput value={real} onValueChange={setReal} allowNegative data-autofocus size="lg" />
        </Field>
        <p className="hint">
          Kas says <strong>{rp(current)}</strong>.{" "}
          {diff === 0 ? "Already matching." : <>An adjustment of <strong>{rp(diff, { sign: true })}</strong> will be added. It doesn't count as income or spending.</>}
        </p>
      </DialogBody>
      <DialogFooter>
        <DialogClose>
          <Button size="lg">Cancel</Button>
        </DialogClose>
        <Button type="submit" variant="solid" size="lg">
          {diff === 0 ? "Done" : "Match balance"}
        </Button>
      </DialogFooter>
    </form>
  );
}

/* --------------------------------------------------------------------------
   Add / edit an account
   -------------------------------------------------------------------------- */

export function AccountDialog({ account, onClose }: { account: Account | "new" | null; onClose: () => void }) {
  return (
    <Dialog open={account !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="sm">{account && <AccountForm account={account} onDone={onClose} />}</DialogContent>
    </Dialog>
  );
}

function AccountForm({ account, onDone }: { account: Account | "new"; onDone: () => void }) {
  const data = useData();
  const isNew = account === "new";
  const base: Account = isNew
    ? { id: crypto.randomUUID(), name: "", role: "spending", openingBalance: 0, openedOn: today(), color: data.accounts.length % 8, order: data.accounts.length }
    : account;
  const [name, setName] = React.useState(base.name);
  const [role, setRole] = React.useState<AccountRole>(base.role);
  const [opening, setOpening] = React.useState(base.openingBalance);
  const [openedOn, setOpenedOn] = React.useState(base.openedOn);
  const [archived, setArchived] = React.useState(!!base.archived);
  const isSalaryAccount = data.settings.salaryAccountId === base.id;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim()) return;
        saveAccount({ ...base, name: name.trim(), role, openingBalance: opening, openedOn, archived: archived || undefined });
        toast(isNew ? `${name.trim()} added` : "Account saved");
        onDone();
      }}
    >
      <DialogHeader>
        <DialogTitle>{isNew ? "Add account" : `Edit ${base.name}`}</DialogTitle>
      </DialogHeader>
      <DialogBody className="stack">
        <Field label="Name" required>
          <Input value={name} onChange={(e) => setName(e.currentTarget.value)} placeholder="GoPay, Jago, Cash…" required data-autofocus={isNew ? "" : undefined} />
        </Field>
        <Select label="Used for" value={role} onChange={(e) => setRole(e.currentTarget.value as AccountRole)}>
          {(Object.keys(ROLE_LABEL) as AccountRole[]).map((r) => (
            <option key={r} value={r}>
              {ROLE_LABEL[r]}
            </option>
          ))}
        </Select>
        <Field
          label={role === "investment" ? "Money put in so far" : "Starting balance"}
          description={
            role === "investment"
              ? "Everything you've deposited minus withdrawals, up to the start date. Kas compares it with what your holdings are worth."
              : "What the account held on the start date, before anything logged here."
          }
        >
          <MoneyInput value={opening} onValueChange={setOpening} allowNegative />
        </Field>
        <Field label="Start date">
          <Input type="date" value={openedOn} onChange={(e) => setOpenedOn(e.currentTarget.value || today())} />
        </Field>
        {!isNew && (
          <Switch
            label="Archived"
            description={isSalaryAccount ? "Your salary account can't be archived." : "Hidden from the dashboard and pickers. History is kept."}
            checked={archived}
            disabled={isSalaryAccount}
            onCheckedChange={setArchived}
            labelPosition="start"
          />
        )}
      </DialogBody>
      <DialogFooter>
        <DialogClose>
          <Button size="lg">Cancel</Button>
        </DialogClose>
        <Button type="submit" variant="solid" size="lg" disabled={!name.trim()}>
          {isNew ? "Add account" : "Save"}
        </Button>
      </DialogFooter>
    </form>
  );
}

/* --------------------------------------------------------------------------
   Add / edit a payday bill
   -------------------------------------------------------------------------- */

export function BillDialog({ bill, onClose }: { bill: Bill | "new" | null; onClose: () => void }) {
  return (
    <Dialog open={bill !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="sm">{bill && <BillForm bill={bill} onDone={onClose} />}</DialogContent>
    </Dialog>
  );
}

function BillForm({ bill, onDone }: { bill: Bill | "new"; onDone: () => void }) {
  const data = useData();
  const isNew = bill === "new";
  const base: Bill = isNew ? { id: crypto.randomUUID(), name: "", amount: 0, categoryId: "subscriptions", accountId: data.settings.salaryAccountId } : bill;
  const [name, setName] = React.useState(base.name);
  const [amount, setAmount] = React.useState(base.amount);
  const [categoryId, setCategoryId] = React.useState(base.categoryId);
  const [accountId, setAccountId] = React.useState(base.accountId);
  const accounts = data.accounts.filter((a) => !a.archived);
  const categories = data.categories.filter((c) => c.kind === "expense");

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim()) return;
        saveBill({ ...base, name: name.trim(), amount, categoryId, accountId });
        toast(isNew ? `${name.trim()} added to payday bills` : "Bill saved");
        onDone();
      }}
    >
      <DialogHeader>
        <DialogTitle>{isNew ? "Add payday bill" : `Edit ${base.name}`}</DialogTitle>
      </DialogHeader>
      <DialogBody className="stack">
        <Field label="Name" required>
          <Input value={name} onChange={(e) => setName(e.currentTarget.value)} placeholder="Spotify, BPJS, phone credit…" required data-autofocus={isNew ? "" : undefined} />
        </Field>
        <Field label="Amount" description="Leave empty if it changes; Kas asks when you pay it and remembers the last one.">
          <MoneyInput value={amount} onValueChange={setAmount} />
        </Field>
        <div className="form-row">
          <Select label="Category" value={categoryId} onChange={(e) => setCategoryId(e.currentTarget.value)}>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
          <Select label="Paid from" value={accountId} onChange={(e) => setAccountId(e.currentTarget.value)}>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </Select>
        </div>
      </DialogBody>
      <DialogFooter>
        {!isNew && (
          <Button
            size="lg"
            className="danger-text"
            onClick={() => {
              removeBill(base.id);
              toast(`${base.name} removed`, { action: { label: "Undo", run: () => saveBill(base) } });
              onDone();
            }}
          >
            Remove
          </Button>
        )}
        <Button type="submit" variant="solid" size="lg" disabled={!name.trim()}>
          {isNew ? "Add bill" : "Save"}
        </Button>
      </DialogFooter>
    </form>
  );
}

/* --------------------------------------------------------------------------
   Confirm (alert dialog): erase, import-replace
   -------------------------------------------------------------------------- */

export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  children: React.ReactNode;
  confirmLabel: string;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent role="alertdialog" size="sm">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{children}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose>
            <Button size="lg">Cancel</Button>
          </DialogClose>
          <Button
            variant="solid"
            size="lg"
            className="danger-solid"
            onClick={() => {
              onConfirm();
              onClose();
            }}
          >
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function ImportConfirmDialog({ preview, onConfirm, onClose }: { preview: ImportPreview | null; onConfirm: () => void; onClose: () => void }) {
  return (
    <ConfirmDialog open={!!preview} title="Replace all data?" confirmLabel="Replace with backup" onConfirm={onConfirm} onClose={onClose}>
      {preview && (
        <>
          The backup from <strong>{preview.exportedAt ? new Date(preview.exportedAt).toLocaleString("en-GB") : "an unknown date"}</strong> has {preview.accounts} accounts and{" "}
          {preview.txns} transactions{preview.from && preview.to ? ` (${fmtDay(preview.from)} to ${fmtDay(preview.to)})` : ""}. Everything currently in Kas will be replaced. Export first if you want to keep it.
        </>
      )}
    </ConfirmDialog>
  );
}
