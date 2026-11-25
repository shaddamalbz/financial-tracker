import type { ISODate } from "../data/types";

/* Calendar-day helpers on "YYYY-MM-DD" strings, all in local time.
   Date objects are built at noon so DST shifts can never move the day. */

const pad = (n: number) => String(n).padStart(2, "0");

export function toISO(d: Date): ISODate {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function fromISO(s: ISODate): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d, 12);
}

export const today = (): ISODate => toISO(new Date());

export function addDays(s: ISODate, n: number): ISODate {
  const d = fromISO(s);
  d.setDate(d.getDate() + n);
  return toISO(d);
}

/** Whole days from a to b (b − a). */
export function daysBetween(a: ISODate, b: ISODate) {
  return Math.round((fromISO(b).getTime() - fromISO(a).getTime()) / 86_400_000);
}

const dayFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });
const dayFullFmt = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long" });
const monthFmt = new Intl.DateTimeFormat("en-GB", { month: "short" });
const monthYearFmt = new Intl.DateTimeFormat("en-GB", { month: "short", year: "2-digit" });

/** 25 Nov */
export const fmtDay = (s: ISODate) => dayFmt.format(fromISO(s));
/** Today · Yesterday · Monday 24 November */
export function fmtDayHeading(s: ISODate) {
  const t = today();
  if (s === t) return "Today";
  if (s === addDays(t, -1)) return "Yesterday";
  return dayFullFmt.format(fromISO(s));
}
/** Nov */
export const fmtMonth = (s: ISODate) => monthFmt.format(fromISO(s));
/** Nov 26 */
export const fmtMonthYear = (s: ISODate) => monthYearFmt.format(fromISO(s));
