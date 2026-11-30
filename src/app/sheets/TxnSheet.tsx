import * as React from "react";
import { Button, Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle, Field, IconButton, Input, Switch, TrashIcon } from "../../ds";
import { activeAccounts } from "../data/ledger";
import { deleteTxn, restoreTxn, saveBill, saveTxn, updateSettings, useData } from "../data/store";
import type { Txn, TxnType } from "../data/types";
import { today } from "../lib/dates";
import { rp } from "../lib/format";
import { fmtDay } from "../lib/dates";
import { AmountPad, ChipGroup, MoneyInput, Segmented } from "../ui/parts";
import { toast } from "../ui/toast";
import { CategoryGlyph } from "../ui/catIcons";
import { burst, type BurstKind } from "../../theme/mangaFx";

/* ==========================================================================
   Add / edit a transaction, as a bottom sheet.
   `draft` prefills it: an existing txn (edit), or a preset such as the
   payday transfer, a sweep, or "cash spent".
   ========================================================================== */

export type Draft = Partial<Txn>;

const TITLES: Record<TxnType, string> = {
  expense: "Expense",
  income: "Income",
  transfer: "Transfer",
  adjust: "Balance adjustment",
};

export function TxnSheet({ draft, onClose }: { draft: Draft | null; onClose: () => void }) {
  return (
    <Dialog open={draft !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent placement="bottom" className="txn-sheet">
        {draft && <TxnForm key={draft.id ?? JSON.stringify(draft)} draft={draft} onDone={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function TxnForm({ draft, onDone }: { draft: Draft; onDone: () => void }) {
  const data = useData();
  const accounts = activeAccounts(data);
  const editing = !!draft.id;

  const [type, setType] = React.useState<TxnType>(draft.type ?? "expense");
  const [amount, setAmount] = React.useState(Math.abs(draft.amount ?? 0));
  const [sign, setSign] = React.useState(draft.type === "adjust" && (draft.amount ?? 0) < 0 ? -1 : 1);
  const [accountId, setAccountId] = React.useState(draft.accountId ?? data.settings.salaryAccountId ?? accounts[0]?.id);
  const [toAccountId, setToAccountId] = React.useState(draft.toAccountId ?? accounts.find((a) => a.id !== accountId)?.id);
  const [fee, setFee] = React.useState(draft.fee ?? 0);
  const [categoryId, setCategoryId] = React.useState(draft.categoryId ?? (draft.type === "income" ? "salary" : "meals"));
  const [date, setDate] = React.useState(draft.date ?? today());
  const [note, setNote] = React.useState(draft.note ?? "");
  const [reimbursable, setReimbursable] = React.useState(!!draft.reimbursable);
  // A reimbursement: the expense it pays back
  const source = draft.reimbursesId ? data.txns.find((t) => t.id === draft.reimbursesId) : undefined;

  const categories = data.categories.filter((c) => c.kind === (type === "income" ? "income" : "expense"));
  // Switching type: pick a category that belongs to it
  React.useEffect(() => {
    if (type === "transfer" || type === "adjust") return;
    if (!categories.some((c) => c.id === categoryId)) setCategoryId(type === "income" ? "salary" : "meals");
  }, [type, categories, categoryId]);

  const sameAccount = type === "transfer" && accountId === toAccountId;
  const hasFee = (type === "transfer" || type === "expense") && fee > 0;
  const canSave = amount > 0 && !!accountId && !sameAccount && (type !== "transfer" || !!toAccountId);

  function tagFor(): Txn["tag"] {
    if (type === "income" && categoryId === "salary") return "salary";
    // Keep preset tags (payday transfer, sweep, cash spent) only while the type still fits
    if (draft.tag === "payday-transfer" || draft.tag === "sweep") return type === "transfer" ? draft.tag : undefined;
    if (draft.tag === "cash-spent" || draft.tag === "bill") return type === "expense" ? draft.tag : undefined;
    if (draft.tag === "match-balance") return type === "adjust" ? draft.tag : undefined;
    if (draft.tag === "card-payment") return type === "transfer" ? draft.tag : undefined;
    return undefined;
  }

  function save(e: React.FormEvent) {
    e.preventDefault();
    if (!canSave) return;
    const tag = tagFor();
    const txn = saveTxn({
      id: draft.id,
      type,
      amount: type === "adjust" ? amount * sign : amount,
      accountId: accountId!,
      toAccountId: type === "transfer" ? toAccountId : undefined,
      fee: (type === "transfer" || type === "expense") && fee > 0 ? fee : undefined,
      categoryId: type === "expense" || type === "income" ? categoryId : undefined,
      note: note.trim() || undefined,
      date,
      tag,
      billId: tag === "bill" ? draft.billId : undefined,
      reimbursable: type === "expense" ? reimbursable || (draft.reimbursable === false ? false : undefined) : undefined,
      reimbursesId: type === "income" && categoryId === "reimbursement" ? draft.reimbursesId : undefined,
    });
    if (tag === "salary") updateSettings({ salaryAmount: amount });
    // First payment of a bill with no amount yet: remember it for next cycle
    const bill = tag === "bill" ? data.settings.bills.find((b) => b.id === draft.billId) : undefined;
    if (bill && bill.amount === 0) saveBill({ ...bill, amount });
    onDone();
    toast(editing ? "Saved changes" : `${TITLES[type]} saved`);
    const kind: BurstKind = tag === "salary" || type === "income" ? "income" : tag === "sweep" ? "sweep" : type === "transfer" ? "transfer" : "save";
    // Burst from the + button once the sheet is out of the way
    requestAnimationFrame(() => burst(document.querySelector(".nav-add"), kind));
    return txn;
  }

  function remove() {
    if (!draft.id) return;
    const removed = deleteTxn(draft.id);
    onDone();
    if (removed) toast("Transaction deleted", { action: { label: "Undo", run: () => restoreTxn(removed) } });
  }

  const accountOptions = accounts.map((a) => ({ value: a.id, label: a.name }));

  return (
    <form onSubmit={save} className="txn-form">
      <DialogHeader>
        <DialogTitle>{editing ? `Edit ${TITLES[type].toLowerCase()}` : `New ${TITLES[type].toLowerCase()}`}</DialogTitle>
      </DialogHeader>
      <DialogBody className="txn-body">
        {type !== "adjust" && (
          <Segmented
            label="Type"
            value={type}
            onChange={setType}
            options={[
              { value: "expense", label: "Expense" },
              { value: "income", label: "Income" },
              { value: "transfer", label: "Transfer" },
            ]}
          />
        )}

        {source && type === "income" && (
          <p className="hint reimburse-for">
            Paying back <strong>{source.note || data.categories.find((c) => c.id === source.categoryId)?.name}</strong> on {fmtDay(source.date)} ({rp(source.amount)}). Change
            the amount if only part was covered.
          </p>
        )}

        {(type === "expense" || type === "income") && (
          <ChipGroup
            label="Category"
            value={categoryId}
            onChange={setCategoryId}
            options={categories.map((c) => ({
              value: c.id,
              label: (
                <>
                  <CategoryGlyph id={c.id} /> {c.name}
                </>
              ),
            }))}
          />
        )}

        {type === "transfer" ? (
          <>
            <ChipGroup label="From" value={accountId} onChange={setAccountId} options={accountOptions} wrap />
            <ChipGroup
              label="To"
              value={toAccountId}
              onChange={setToAccountId}
              options={accountOptions.map((o) => ({ ...o, disabled: o.value === accountId }))}
              wrap
            />
          </>
        ) : (
          <ChipGroup label={type === "income" ? "Into" : "Account"} value={accountId} onChange={setAccountId} options={accountOptions} wrap />
        )}

        <div className="form-row">
          <Field label="Date">
            <Input type="date" value={date} max="2999-12-31" required onChange={(e) => setDate(e.currentTarget.value || today())} />
          </Field>
          {(type === "transfer" || type === "expense") && (
            <Field label="Admin fee" optional>
              <MoneyInput value={fee} onValueChange={setFee} />
            </Field>
          )}
        </div>
        {type === "expense" && (
          <Switch
            label="Can be reimbursed"
            description="Kas keeps it in a waiting list until the money comes back."
            checked={reimbursable}
            onCheckedChange={setReimbursable}
            labelPosition="start"
          />
        )}
        <Field label="Note" optional>
          <Input value={note} onChange={(e) => setNote(e.currentTarget.value)} placeholder={type === "expense" ? "Nasi padang, galon, Grab…" : ""} enterKeyHint="done" />
        </Field>

      </DialogBody>
      <DialogFooter className="txn-footer">
        <AmountPad
          value={amount}
          onChange={setAmount}
          flow={type === "income" ? "in" : undefined}
          caption={
            hasFee && (
              <>
                + {rp(fee)} admin · total <strong>{rp(amount + fee)}</strong>
              </>
            )
          }
          before={
            type === "adjust" && (
              <button type="button" className="sign-toggle" onClick={() => setSign(-sign)} aria-label={sign > 0 ? "Adding money, switch to removing" : "Removing money, switch to adding"}>
                {sign > 0 ? "+" : "−"}
              </button>
            )
          }
        />
        <div className="txn-actions">
        {editing && (
          <IconButton variant="outline" size="lg" icon={<TrashIcon />} onClick={remove} className="danger-text" aria-label="Delete transaction" />
        )}
        <Button type="submit" variant="solid" size="lg" disabled={!canSave} className="save-btn">
          {sameAccount ? "Pick two different accounts" : editing ? "Save changes" : `Save ${TITLES[type].toLowerCase()}`}
        </Button>
        </div>
      </DialogFooter>
    </form>
  );
}
