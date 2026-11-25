import * as React from "react";
import { Input, cx, type IconComponent } from "../../ds";
import { IconTile } from "./catIcons";
import { digits, rp } from "../lib/format";
import { BackspaceIcon } from "./icons";

/* Small app-level building blocks on top of the ds. */

export function Card({ className, tone, ...props }: React.HTMLAttributes<HTMLElement> & { tone?: "accent" }) {
  return <section className={cx("card", className)} data-tone={tone} {...props} />;
}

export function CardHeader({ title, aside, sub }: { title: React.ReactNode; aside?: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <div className="card-header">
      <div>
        <h2 className="card-title title">{title}</h2>
        {sub && <p className="card-sub">{sub}</p>}
      </div>
      {aside}
    </div>
  );
}

/** Money text. `flow` colors income green; spending stays ink. */
export function Money({ value, sign, flow, className }: { value: number; sign?: boolean; flow?: "in" | "out"; className?: string }) {
  return (
    <span className={cx("money", className)} data-flow={flow}>
      {rp(value, { sign })}
    </span>
  );
}

/* --------------------------------------------------------------------------
   Segmented control: a radio group drawn as one pill row
   -------------------------------------------------------------------------- */

export function Segmented<V extends string>({
  value,
  onChange,
  options,
  label,
  size = "md",
}: {
  value: V;
  onChange: (v: V) => void;
  options: { value: V; label: React.ReactNode }[];
  label: string;
  size?: "sm" | "md";
}) {
  const name = React.useId();
  return (
    <div className="segmented" role="radiogroup" aria-label={label} data-size={size}>
      {options.map((o) => (
        <label key={o.value} className="segmented-item">
          <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} />
          <span>{o.label}</span>
        </label>
      ))}
    </div>
  );
}

/* --------------------------------------------------------------------------
   Chips: single choice from a short list (accounts, categories)
   -------------------------------------------------------------------------- */

export function ChipGroup<V extends string>({
  value,
  onChange,
  options,
  label,
  wrap,
}: {
  value: V | undefined;
  onChange: (v: V) => void;
  options: { value: V; label: React.ReactNode; disabled?: boolean }[];
  label: string;
  wrap?: boolean;
}) {
  const name = React.useId();
  const rowRef = React.useRef<HTMLDivElement>(null);
  // A preset choice (a bill's category) may sit far right in the scrolling row:
  // bring it into view on open. Only the row scrolls, never the page.
  React.useLayoutEffect(() => {
    const row = rowRef.current;
    const chip = row?.querySelector<HTMLElement>("input:checked")?.closest<HTMLElement>(".chip");
    if (!row || !chip || wrap) return;
    const r = row.getBoundingClientRect();
    const c = chip.getBoundingClientRect();
    if (c.right > r.right || c.left < r.left) row.scrollLeft += c.left - r.left - 20;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <fieldset className="chips-field">
      <legend className="field-label">{label}</legend>
      <div className="chips" data-wrap={wrap ? "" : undefined} ref={rowRef}>
        {options.map((o) => (
          <label key={o.value} className="chip" data-disabled={o.disabled ? "" : undefined}>
            <input
              type="radio"
              name={name}
              value={o.value}
              checked={value === o.value}
              disabled={o.disabled}
              onChange={() => onChange(o.value)}
            />
            <span>{o.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/* --------------------------------------------------------------------------
   MoneyInput: a text field that shows 1.250.000 while you type.
   inputMode="numeric" brings up the number pad on phones.
   -------------------------------------------------------------------------- */

export function MoneyInput({
  value,
  onValueChange,
  allowNegative,
  ...props
}: Omit<React.ComponentProps<typeof Input>, "value" | "onChange" | "type"> & {
  value: number;
  onValueChange: (v: number) => void;
  allowNegative?: boolean;
}) {
  const negative = allowNegative && value < 0;
  return (
    <Input
      {...props}
      inputMode="numeric"
      autoComplete="off"
      start={<span className="input-prefix">Rp</span>}
      value={value === 0 ? "" : (negative ? "-" : "") + digits(Math.abs(value))}
      placeholder="0"
      onChange={(e) => {
        const raw = e.currentTarget.value;
        const n = Number(raw.replace(/\D/g, "").slice(0, 13)) || 0;
        onValueChange(allowNegative && raw.trim().startsWith("-") ? -n : n);
      }}
    />
  );
}

/* --------------------------------------------------------------------------
   Keypad: big keys for amounts, with 000 (Rupiah amounts are mostly
   thousands). Also listens to a hardware keyboard while mounted.
   -------------------------------------------------------------------------- */

const MAX = 999_999_999_999;

export function Keypad({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const press = React.useCallback(
    (key: string) => {
      if (key === "back") return onChange(Math.floor(value / 10));
      if (key === "clear") return onChange(0);
      const next = Number(String(value === 0 ? "" : value) + key) || 0;
      if (next <= MAX) onChange(next);
    },
    [value, onChange],
  );

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      // Leave typing alone in text fields; radios/checkboxes don't take digits
      const typing = t.closest("textarea, select, input:not([type=radio]):not([type=checkbox]):not([type=button])");
      if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === "Backspace") press("back");
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [press]);

  const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "000", "0", "back"];
  return (
    <div className="keypad" role="group" aria-label="Amount keypad">
      {keys.map((k) => (
        <button
          key={k}
          type="button"
          className="keypad-key"
          onClick={() => press(k)}
          onContextMenu={k === "back" ? (e) => (e.preventDefault(), press("clear")) : undefined}
          aria-label={k === "back" ? "Delete digit" : k}
          data-key={k}
        >
          {k === "back" ? <BackspaceIcon size={24} /> : k}
        </button>
      ))}
    </div>
  );
}

/* --------------------------------------------------------------------------
   Native select styled like a ds control (keeps the phone's own picker)
   -------------------------------------------------------------------------- */

export function Select({ label, children, ...props }: React.SelectHTMLAttributes<HTMLSelectElement> & { label: string }) {
  const id = React.useId();
  return (
    <div className="select-field">
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      <div className="ds-control-box select-box">
        <select id={id} {...props}>
          {children}
        </select>
      </div>
    </div>
  );
}

export function EmptyState({ icon, title, children }: { icon: IconComponent; title: string; children?: React.ReactNode }) {
  return (
    <div className="empty">
      <IconTile icon={icon} tone={5} size="lg" />
      <p className="empty-title title">{title}</p>
      {children && <div className="empty-body">{children}</div>}
    </div>
  );
}
