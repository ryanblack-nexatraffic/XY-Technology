import type { TaxComponent, TaxLine } from "./types";

/** Rounds half away from zero, matching PostgreSQL's numeric round(). */
export function round(value: number, decimals: number) {
  const shifted = Number(`${Math.abs(value).toFixed(8)}e${decimals}`);
  return (Math.sign(value) * Math.round(shifted)) / 10 ** decimals || 0;
}

/** Live preview only. The database calculates and stores the real figures. */
export function lineTotals(price: number, qty: number, discount: number, rate: number, decimals: number) {
  const taxable = round(price * qty - discount, 4);
  const tax = round((taxable * rate) / 100, decimals);
  return { taxable, tax, total: round(taxable + tax, 4) };
}

export function splitTax(total: number, rate: number | null, label: string, components: TaxComponent[], decimals: number): TaxLine[] {
  if (!components.length) return [{ label, rate, amount: total }];
  let left = total;
  return components.map((c, i) => {
    const amount = i === components.length - 1 ? left : round((total * c.share) / 100, decimals);
    left = round(left - amount, 4);
    return { label: c.label, rate: rate === null ? null : round((rate * c.share) / 100, 3), amount };
  });
}

export const percent = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

/** Call and WhatsApp links, only when the number is complete enough to work. */
export function contactLinks(phone: string, countryCode: string | null) {
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 10) return null;
  const full = phone.trim().startsWith("+") ? digits : countryCode ? countryCode + digits.slice(-10) : null;
  return { tel: `tel:${full ? `+${full}` : digits}`, whatsapp: full ? `https://wa.me/${full}` : null };
}

export const RANGES = [
  ["all", "All time"], ["today", "Today"], ["week", "Last 7 days"], ["month", "This month"], ["lastmonth", "Last month"], ["fy", "Financial year"], ["custom", "Custom"],
] as const;
export type RangeKey = (typeof RANGES)[number][0];

const iso = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10);
export const isDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));

/** Calendar dates in the company's time zone. `today` is that zone's current date. */
export function dateRange(key: string, today: string, fiscalStart: number, from?: string, to?: string): { from: string | null; to: string | null } {
  const [y, m, d] = today.split("-").map(Number);
  switch (key) {
    case "today": return { from: today, to: today };
    case "week": return { from: iso(y, m - 1, d - 6), to: today };
    case "month": return { from: iso(y, m - 1, 1), to: today };
    case "lastmonth": return { from: iso(y, m - 2, 1), to: iso(y, m - 1, 0) };
    case "fy": return { from: iso(m >= fiscalStart ? y : y - 1, fiscalStart - 1, 1), to: today };
    case "custom": return { from: isDate(from) ? from : null, to: isDate(to) ? to : null };
    default: return { from: null, to: null };
  }
}

export function profit(d: { gross: number; taxable: number }, e: { approved: number; approved_net: number }, includesTax: boolean) {
  const revenue = includesTax ? d.gross : d.taxable;
  const expenses = includesTax ? e.approved : e.approved_net;
  const result = revenue - expenses;
  return { revenue, expenses, result, margin: revenue ? (result / revenue) * 100 : 0 };
}
