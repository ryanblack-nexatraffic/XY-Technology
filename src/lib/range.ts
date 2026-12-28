import "server-only";
import { dateRange, RANGES } from "./calc";
import type { Session } from "./session";

export function readRange(s: Session, get: (k: string) => string) {
  const key = RANGES.some(([k]) => k === get("range")) ? get("range") : "all";
  const r = dateRange(key, s.today, s.settings.fiscal_year_start_month ?? 1, get("from"), get("to"));
  const f = s.format;
  const label = !r.from && !r.to ? "All time" : r.from && r.to ? (r.from === r.to ? f.date(r.from) : `${f.date(r.from)} to ${f.date(r.to)}`) : r.from ? `From ${f.date(r.from)}` : `Up to ${f.date(r.to)}`;
  return { key, ...r, label, backwards: !!(r.from && r.to && r.from > r.to) };
}
