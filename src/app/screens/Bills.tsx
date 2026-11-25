import * as React from "react";
import { Button, CheckIcon } from "../../ds";
import type { PaydayState } from "../data/ledger";
import { deleteTxn, payBill, useData } from "../data/store";
import type { Bill, Txn } from "../data/types";
import { today } from "../lib/dates";
import { rp, rpShort } from "../lib/format";
import type { Draft } from "../sheets/TxnSheet";
import { CategoryTile, IconTile, ReceiptIcon } from "../ui/catIcons";
import { Card } from "../ui/parts";
import { toast } from "../ui/toast";
import { burst } from "../../theme/mangaFx";

/* ==========================================================================
   Payday bills: a checklist for this cycle's fixed costs.
   Tap a bill to pay it (one expense, tagged to the bill). A bill without an
   amount opens the sheet so you can type it; Kas remembers it next cycle.
   Tap a paid bill to edit or delete that payment.
   ========================================================================== */

export function BillsCard({ pay, onAdd }: { pay: PaydayState; onAdd: (d: Draft) => void }) {
  const data = useData();
  const accName = (id: string) => data.accounts.find((a) => a.id === id)?.name ?? "?";
  const paidCount = pay.bills.filter((b) => b.paid).length;
  const allPaid = paidCount === pay.bills.length;
  const unpaidKnown = pay.bills.filter((b) => !b.paid && b.bill.amount > 0);
  const unpaidTotal = unpaidKnown.reduce((s, b) => s + b.bill.amount, 0);
  const unknownCount = pay.bills.filter((b) => !b.paid && b.bill.amount === 0).length;
  const [open, setOpen] = React.useState(!allPaid);
  React.useEffect(() => {
    if (allPaid) setOpen(false);
  }, [allPaid]);

  function payOne(bill: Bill, el: HTMLElement) {
    if (bill.amount === 0) {
      onAdd({ type: "expense", amount: 0, accountId: bill.accountId, categoryId: bill.categoryId, note: bill.name, tag: "bill", billId: bill.id, date: today() });
      return;
    }
    const txn = payBill(bill, bill.amount, today());
    burst(el, "save");
    toast(`${bill.name} paid`, { action: { label: "Undo", run: () => deleteTxn(txn.id) } });
  }

  function payAll(el: HTMLElement) {
    const txns: Txn[] = unpaidKnown.map(({ bill }) => payBill(bill, bill.amount, today()));
    burst(el, "sweep");
    toast(`Paid ${txns.length} bills · ${rpShort(unpaidTotal)}`, {
      action: { label: "Undo", run: () => txns.forEach((t) => deleteTxn(t.id)) },
    });
  }

  return (
    <Card className="bills" tone={allPaid ? undefined : "accent"}>
      <div className="bills-head">
        <IconTile icon={allPaid ? CheckIcon : ReceiptIcon} tone={allPaid ? 3 : 2} size="lg" className="prompt-tile" />
        <div className="bills-head-text">
          <h2 className="title">{allPaid ? "Bills all paid" : "Payday bills"}</h2>
          <p className="card-sub">
            {paidCount} of {pay.bills.length} paid
            {unpaidTotal > 0 && <> · {rp(unpaidTotal)} left</>}
            {unknownCount > 0 && <> · {unknownCount} need an amount</>}
          </p>
        </div>
        {allPaid && (
          <Button variant="ghost" onClick={() => setOpen(!open)} aria-expanded={open}>
            {open ? "Hide" : "Show"}
          </Button>
        )}
      </div>
      <div className="progress" role="progressbar" aria-label="Bills paid" aria-valuemin={0} aria-valuemax={pay.bills.length} aria-valuenow={paidCount}>
        <span style={{ width: `${(paidCount / pay.bills.length) * 100}%` }} />
      </div>

      {open && (
        <ul className="bill-list">
          {pay.bills.map(({ bill, paid }) => (
            <li key={bill.id}>
              <button
                type="button"
                className="bill-row"
                data-paid={paid ? "" : undefined}
                onClick={(e) => (paid ? onAdd(paid) : payOne(bill, e.currentTarget))}
                aria-label={paid ? `${bill.name}, paid ${rp(paid.amount)}. Edit payment` : bill.amount ? `Pay ${bill.name}, ${rp(bill.amount)}` : `Pay ${bill.name}, enter amount`}
              >
                <CategoryTile id={bill.categoryId} size="sm" />
                <span className="bill-main">
                  <span className="bill-name">{bill.name}</span>
                  <span className="txn-sub">{paid ? `Paid · ${accName(paid.accountId)}` : accName(bill.accountId)}</span>
                </span>
                <span className="bill-amount" data-unset={!paid && bill.amount === 0 ? "" : undefined}>
                  {paid ? rp(paid.amount) : bill.amount ? rp(bill.amount) : "Set amount"}
                </span>
                <span className="bill-check" aria-hidden="true">
                  {paid && <CheckIcon />}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {open && unpaidKnown.length > 1 && (
        <Button variant="solid" size="lg" className="pay-all" onClick={(e) => payAll(e.currentTarget)}>
          Pay all {unpaidKnown.length} · {rpShort(unpaidTotal)}
        </Button>
      )}
    </Card>
  );
}

