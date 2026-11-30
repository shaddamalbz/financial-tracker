import * as React from "react";
import { Input, cx, type IconComponent } from "../../ds";
import { IconTile } from "./catIcons";
import { rp } from "../lib/format";
import { MAX_AMOUNT, applyKey, formatAmount, readTyped, useCaret } from "../lib/caret";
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
   inputMode="numeric" brings up the number pad on phones. The caret stays
   next to the digit you're editing while the dots reformat (lib/caret.ts).
   -------------------------------------------------------------------------- */

export function MoneyInput({
  value,
  onValueChange,
  allowNegative,
  unit = "Rp",
  ...props
}: Omit<React.ComponentProps<typeof Input>, "value" | "onChange" | "type"> & {
  value: number;
  onValueChange: (v: number) => void;
  allowNegative?: boolean;
  /** Prefix shown in the field; null for a plain count (lots) */
  unit?: string | null;
}) {
  const ref = React.useRef<HTMLInputElement>(null);
  const formatted = formatAmount(allowNegative ? value : Math.abs(value));
  const keepCaret = useCaret(ref, formatted);
  return (
    <Input
      {...props}
      ref={ref}
      inputMode="numeric"
      autoComplete="off"
      start={unit ? <span className="input-prefix">{unit}</span> : undefined}
      value={formatted}
      placeholder="0"
      onChange={(e) => {
        const el = e.currentTarget;
        const { value: n, k } = readTyped(el.value, el.selectionStart ?? el.value.length);
        keepCaret(k);
        onValueChange(allowNegative && el.value.trim().startsWith("-") ? -n : n);
      }}
    />
  );
}

/* --------------------------------------------------------------------------
   AmountPad: the big amount + keypad of the transaction sheet.
   The amount is a real input with inputMode="none": tap anywhere in the
   number to put the caret there (the phone keyboard stays hidden) and the
   keypad types or deletes AT the caret, so fixing a middle digit is easy.
   000 because Rupiah amounts are mostly thousands. Long-press ⌫ clears.
   Keys never take focus, so the caret stays visible while you type.
   -------------------------------------------------------------------------- */

export function AmountPad({
  value,
  onChange,
  flow,
  before,
  caption,
}: {
  value: number;
  onChange: (v: number) => void;
  flow?: "in";
  /** Shown before "Rp" (the +/− toggle for adjustments) */
  before?: React.ReactNode;
  /** A line under the amount ("+ Rp 2.500 admin · total …") */
  caption?: React.ReactNode;
}) {
  const ref = React.useRef<HTMLInputElement>(null);
  const formatted = formatAmount(value);
  const keepCaret = useCaret(ref, formatted);

  const press = (key: string) => {
    const el = ref.current;
    if (!el) return;
    if (key === "clear") {
      keepCaret(0);
      onChange(0);
      return;
    }
    // Not focused (you tapped a chip meanwhile): type at the end again
    const focused = document.activeElement === el;
    const start = focused ? (el.selectionStart ?? formatted.length) : formatted.length;
    const end = focused ? (el.selectionEnd ?? formatted.length) : formatted.length;
    const next = applyKey(formatted, start, end, key);
    if (next.value > MAX_AMOUNT) return;
    if (!focused) el.focus({ preventScroll: true });
    keepCaret(next.k);
    onChange(next.value);
  };

  // A hardware keyboard works anywhere in the sheet, not just in the field
  const pressRef = React.useRef(press);
  pressRef.current = press;
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      const typing = t.closest("textarea, select, input:not([type=radio]):not([type=checkbox]):not([type=button])");
      if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
      if (/^\d$/.test(e.key)) pressRef.current(e.key);
      else if (e.key === "Backspace") pressRef.current("back");
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "000", "0", "back"];
  return (
    <div className="amount-pad">
      <div className="amount-display" data-flow={flow}>
        {before}
        <span className="amount-rp" aria-hidden="true">
          Rp
        </span>
        <input
          ref={ref}
          className="amount-input"
          inputMode="none"
          autoComplete="off"
          aria-label="Amount in rupiah"
          placeholder="0"
          value={formatted}
          size={Math.max(1, formatted.length)}
          data-autofocus=""
          onChange={(e) => {
            // Hardware keyboard or paste straight into the field
            const el = e.currentTarget;
            const next = readTyped(el.value, el.selectionStart ?? el.value.length);
            if (next.value > MAX_AMOUNT) return;
            keepCaret(next.k);
            onChange(next.value);
          }}
        />
      </div>
      {caption && (
        <p className="amount-caption" aria-live="polite">
          {caption}
        </p>
      )}
      <div className="keypad" role="group" aria-label="Amount keypad">
        {keys.map((k) => (
          <button
            key={k}
            type="button"
            className="keypad-key"
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => press(k)}
            onContextMenu={k === "back" ? (e) => (e.preventDefault(), press("clear")) : undefined}
            aria-label={k === "back" ? "Delete digit (hold to clear)" : k}
            data-key={k}
          >
            {k === "back" ? <BackspaceIcon size={22} /> : k}
          </button>
        ))}
      </div>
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
