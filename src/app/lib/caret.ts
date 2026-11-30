import * as React from "react";
import { digits } from "./format";

/* ==========================================================================
   Caret-safe money editing.
   Amount fields reformat as you type (1250000 → 1.250.000). Setting a new
   value moves the browser's caret to the end, so editing a digit in the
   middle used to jump you away. The fix: remember how many DIGITS sit
   before the caret, reformat, then put the caret back after that many
   digits. Dots come and go; the caret stays next to the same digit.
   ========================================================================== */

export const MAX_AMOUNT = 999_999_999_999;

/** "1.250.000" (empty for 0) */
export const formatAmount = (n: number) => (n === 0 ? "" : (n < 0 ? "-" : "") + digits(Math.abs(n)));

const countDigits = (s: string) => (s.match(/\d/g) ?? []).length;

/** Caret index in `formatted` that sits right after the k-th digit. */
export function caretAfterDigits(formatted: string, k: number) {
  if (k <= 0) {
    const first = formatted.search(/\d/);
    return first === -1 ? formatted.length : first;
  }
  let seen = 0;
  for (let i = 0; i < formatted.length; i++) {
    if (/\d/.test(formatted[i]) && ++seen === k) return i + 1;
  }
  return formatted.length;
}

/** Digits → number, dropping leading zeros, and how many of them sat before `k`. */
function parse(ds: string, k: number) {
  const zeros = ds.match(/^0+/)?.[0].length ?? 0;
  return { value: Number(ds) || 0, k: Math.max(0, k - Math.min(zeros, k)) };
}

/** A key press (digit(s) or "back") applied at the current selection. */
export function applyKey(formatted: string, start: number, end: number, key: string) {
  const ds = formatted.replace(/\D/g, "");
  let a = countDigits(formatted.slice(0, start));
  const b = countDigits(formatted.slice(0, end));
  if (key === "back") {
    if (a === b) a = Math.max(0, a - 1);
    return parse(ds.slice(0, a) + ds.slice(b), a);
  }
  return parse(ds.slice(0, a) + key + ds.slice(b), a + key.length);
}

/** Native typing/paste: the raw text and caret after the browser's own edit. */
export function readTyped(raw: string, caret: number) {
  return parse(raw.replace(/\D/g, "").slice(0, 13), countDigits(raw.slice(0, caret)));
}

/**
 * Keeps the caret next to the same digit across reformatting.
 * Call `keep(k)` right before setting a new value; the caret is restored
 * after React renders the formatted text.
 */
export function useCaret(ref: React.RefObject<HTMLInputElement | null>, formatted: string) {
  const pending = React.useRef<number | null>(null);
  React.useLayoutEffect(() => {
    const el = ref.current;
    if (pending.current === null || !el) return;
    const pos = caretAfterDigits(formatted, pending.current);
    pending.current = null;
    if (document.activeElement === el) el.setSelectionRange(pos, pos);
  });
  return React.useCallback((k: number) => {
    pending.current = k;
  }, []);
}
