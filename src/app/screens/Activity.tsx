import * as React from "react";
import { Button, Input, SearchIcon } from "../../ds";
import { activeAccounts } from "../data/ledger";
import { useData } from "../data/store";
import type { AppData, Txn } from "../data/types";
import { fmtDay, fmtDayHeading } from "../lib/dates";
import { rp } from "../lib/format";
import type { Draft } from "../sheets/TxnSheet";
import { EmptyState, Segmented, Select } from "../ui/parts";
import { BroomIcon, CardIcon, CategoryTile, IconTile, InboxIcon, MagnifyIcon, PiggyIcon, ScaleIcon, SwapIcon } from "../ui/catIcons";

/* ==========================================================================
   Activity: every transaction, newest first, grouped by day.
   ========================================================================== */

type Filter = "all" | "out" | "in" | "move";
const PAGE = 150;

export function Activity({ onOpen }: { onOpen: (d: Draft) => void }) {
  const data = useData();
  const [query, setQuery] = React.useState("");
  const [filter, setFilter] = React.useState<Filter>("all");
  const [account, setAccount] = React.useState("all");
  const [limit, setLimit] = React.useState(PAGE);

  const cats = React.useMemo(() => new Map(data.categories.map((c) => [c.id, c])), [data.categories]);
  const accName = React.useMemo(() => new Map(data.accounts.map((a) => [a.id, a.name])), [data.accounts]);

  const list = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.txns
      .filter((t) => {
        if (filter === "out" && t.type !== "expense") return false;
        if (filter === "in" && t.type !== "income") return false;
        if (filter === "move" && t.type !== "transfer" && t.type !== "adjust") return false;
        if (account !== "all" && t.accountId !== account && t.toAccountId !== account) return false;
        if (!q) return true;
        const hay = [t.note, cats.get(t.categoryId ?? "")?.name, accName.get(t.accountId), accName.get(t.toAccountId ?? ""), String(t.amount)]
          .join(" ")
          .toLowerCase();
        return hay.includes(q);
      })
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.createdAt - a.createdAt));
  }, [data.txns, query, filter, account, cats, accName]);

  const shown = list.slice(0, limit);
  const groups: { date: string; items: Txn[] }[] = [];
  for (const t of shown) {
    const g = groups[groups.length - 1];
    if (g?.date === t.date) g.items.push(t);
    else groups.push({ date: t.date, items: [t] });
  }

  return (
    <div className="screen">
      <header className="screen-header">
        <h1 className="screen-title title">Activity</h1>
      </header>
      <div className="filters">
        <Input type="search" aria-label="Search transactions" placeholder="Search notes, categories, amounts" start={<SearchIcon />} value={query} onChange={(e) => setQuery(e.currentTarget.value)} />
        <Segmented
          label="Show"
          value={filter}
          onChange={setFilter}
          options={[
            { value: "all", label: "All" },
            { value: "out", label: "Out" },
            { value: "in", label: "In" },
            { value: "move", label: "Moves" },
          ]}
        />
        <Select label="Account" value={account} onChange={(e) => setAccount(e.currentTarget.value)}>
          <option value="all">All accounts</option>
          {activeAccounts(data).map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </Select>
      </div>

      {list.length === 0 ? (
        <EmptyState icon={data.txns.length ? MagnifyIcon : InboxIcon} title={data.txns.length ? "No matches" : "Nothing here yet"}>
          {data.txns.length ? "Try another search or filter." : "Tap + to log your first transaction."}
        </EmptyState>
      ) : (
        <>
          {groups.map((g) => {
            const net = g.items.reduce((sum, t) => sum + (t.type === "income" ? t.amount : t.type === "expense" ? -(t.amount + (t.fee ?? 0)) : t.type === "transfer" ? -(t.fee ?? 0) : 0), 0);
            return (
              <section key={g.date} className="day-group card">
                <h2 className="day-heading">
                  <span>{fmtDayHeading(g.date)}</span>
                  {net !== 0 && <span className="day-net">{rp(net, { sign: true })}</span>}
                </h2>
                <ul className="txn-list">
                  {g.items.map((t) => (
                    <TxnRow key={t.id} txn={t} data={data} onOpen={() => onOpen(t)} />
                  ))}
                </ul>
              </section>
            );
          })}
          {list.length > limit && (
            <Button size="lg" className="more-btn" onClick={() => setLimit(limit + PAGE)}>
              Show older ({list.length - limit} more)
            </Button>
          )}
        </>
      )}
    </div>
  );
}

/* --------------------------------------------------------------------------
   One row: icon, what it was, where, and the amount
   -------------------------------------------------------------------------- */

const TAG_LABEL: Partial<Record<NonNullable<Txn["tag"]>, string>> = {
  "payday-transfer": "Payday transfer",
  sweep: "Leftover sweep",
  "cash-spent": "Cash spent",
  "match-balance": "Matched to bank",
  bill: "Payday bill",
  "card-payment": "Card payment",
};

export function TxnRow({ txn: t, data, onOpen, showDate }: { txn: Txn; data: AppData; onOpen: () => void; showDate?: boolean }) {
  const cat = data.categories.find((c) => c.id === t.categoryId);
  const acc = (id?: string) => data.accounts.find((a) => a.id === id)?.name ?? "?";

  let tile = <CategoryTile id={t.categoryId} />;
  let title = cat?.name ?? "Other";
  let sub = acc(t.accountId);
  let note = t.note;
  if (t.type === "transfer") {
    tile = (
      <IconTile
        icon={t.tag === "sweep" ? BroomIcon : t.tag === "payday-transfer" ? PiggyIcon : t.tag === "card-payment" ? CardIcon : SwapIcon}
        tone={t.tag === "card-payment" ? 5 : t.tag ? 3 : 4}
      />
    );
    title = `${acc(t.accountId)} → ${acc(t.toAccountId)}`;
    sub = TAG_LABEL[t.tag!] ?? "Transfer";
    if (t.fee) sub += ` · fee ${rp(t.fee)}`;
  } else if (t.type === "adjust") {
    tile = <IconTile icon={ScaleIcon} tone={2} />;
    title = "Balance adjustment";
  } else if (t.tag === "bill" && t.note) {
    // A bill reads best by its own name ("Rent"), with the category underneath
    title = t.note;
    note = undefined;
    sub = `${cat?.name ?? "Bill"} · ${sub}`;
  } else if (t.tag && TAG_LABEL[t.tag]) {
    sub = `${TAG_LABEL[t.tag]} · ${sub}`;
  }
  if (t.type === "expense" && t.fee) sub = `incl. admin ${rp(t.fee)} · ${sub}`;
  if (t.type === "expense" && t.reimbursable) {
    const back = data.txns.filter((x) => x.reimbursesId === t.id).reduce((s, x) => s + x.amount, 0);
    sub = `${back ? `Reimbursed ${rp(back)}` : "Waiting for reimbursement"} · ${sub}`;
  }
  if (note) sub = `${note} · ${sub}`;
  if (showDate) sub = `${fmtDay(t.date)} · ${sub}`;

  const flow = t.type === "income" ? "in" : undefined;
  const value = t.type === "expense" ? -(t.amount + (t.fee ?? 0)) : t.amount;
  return (
    <li>
      <button type="button" className="txn-row" onClick={onOpen}>
        {tile}
        <span className="txn-main">
          <span className="txn-title">{title}</span>
          <span className="txn-sub">{sub}</span>
        </span>
        <span className="money txn-amount" data-flow={flow} data-move={t.type === "transfer" ? "" : undefined}>
          {t.type === "transfer" ? rp(t.amount) : rp(value, { sign: t.type !== "expense" })}
        </span>
      </button>
    </li>
  );
}
