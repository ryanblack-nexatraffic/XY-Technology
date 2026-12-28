import type { Settings } from "./types";

type Config = Pick<Settings, "currency_code" | "number_locale" | "money_decimals" | "timezone">;

export function todayIn(timezone: string | null) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: timezone ?? "UTC", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

/** Everything the interface shows comes from the company's own currency, locale and time zone. */
export function makeFormat(s: Config) {
  const timeZone = s.timezone ?? "UTC";
  const decimals = s.money_decimals ?? 2;
  const style = s.currency_code ? ({ style: "currency", currency: s.currency_code, currencyDisplay: "narrowSymbol" } as const) : {};
  const money = new Intl.NumberFormat(s.number_locale, { ...style, minimumFractionDigits: 0, maximumFractionDigits: decimals });
  const exact = new Intl.NumberFormat(s.number_locale, { ...style, minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  const compact = new Intl.NumberFormat(s.number_locale, { ...style, notation: "compact", maximumFractionDigits: 1 });
  const num = new Intl.NumberFormat(s.number_locale);
  const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  const instant = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone });
  const instantDay = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone });
  return {
    money: (v: number) => (Number.isInteger(v) ? money.format(v) : exact.format(v)),
    short: (v: number) => (Math.abs(v) < 100000 ? money.format(Math.round(v)) : compact.format(v)),
    number: (v: number) => num.format(v),
    /** A calendar date (2026-12-28) or an instant. */
    date: (v: string | null | undefined) => (!v ? "Not set" : v.length === 10 ? day.format(new Date(`${v}T00:00:00Z`)) : instantDay.format(new Date(v))),
    dateTime: (v: string) => instant.format(new Date(v)),
    month: (v: string) => new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" }).format(new Date(`${v}-01T00:00:00Z`)),
    monthLong: (v: string) => new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${v}-01T00:00:00Z`)),
  };
}
export type Format = ReturnType<typeof makeFormat>;

export const fileSize = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
