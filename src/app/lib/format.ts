/* Rupiah and date formatting. UI copy is English, numbers follow Indonesian
   convention: Rp 1.250.000 (dots for thousands, no decimals). */

const idr = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 });

/** Rp 1.250.000 · −Rp 50.000 */
export function rp(value: number, opts: { sign?: boolean } = {}) {
  const abs = idr.format(Math.abs(Math.round(value)));
  if (value < 0) return `−Rp ${abs}`;
  if (opts.sign && value > 0) return `+Rp ${abs}`;
  return `Rp ${abs}`;
}

const one = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 });

/** Short form for tight spots: Rp 1,2 jt · Rp 850 rb · Rp 3,4 M */
export function rpShort(value: number, opts: { sign?: boolean } = {}) {
  const abs = Math.abs(value);
  let body: string;
  if (abs >= 1e9) body = `${one.format(abs / 1e9)} M`;
  else if (abs >= 1e6) body = `${one.format(abs / 1e6)} jt`;
  else if (abs >= 1e3) body = `${one.format(abs / 1e3)} rb`;
  else body = idr.format(abs);
  if (value < 0) return `−Rp ${body}`;
  if (opts.sign && value > 0) return `+Rp ${body}`;
  return `Rp ${body}`;
}

/** Bare number with dots, for the keypad display: 1.250.000 */
export const digits = (value: number) => idr.format(value);

export function percent(value: number) {
  return new Intl.NumberFormat("en", { style: "percent", maximumFractionDigits: 0 }).format(value);
}

/** Chart axis ticks: 20 jt, 850 rb (the "Rp" is in the chart's title) */
export const axisRp = (value: number) => rpShort(value).replace("Rp ", "");
