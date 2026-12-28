import "server-only";
import type { CompanyOptions } from "@/components/features/settings";

/** Choices for the company form. Built on the server so every browser shows the same list. */
export function companyOptions(current?: { currency: string | null; timezone: string | null; locale: string | null }): CompanyOptions {
  const names = new Intl.DisplayNames("en", { type: "currency" });
  const add = (list: string[], v?: string | null) => (v && !list.includes(v) ? [v, ...list] : list);
  const locales = [["en-IN", "1,23,45,678.90 (Indian)"], ["en-US", "12,345,678.90"], ["de-DE", "12.345.678,90"], ["fr-FR", "12 345 678,90"], ["de-CH", "12\u2019345\u2019678.90"]].map(([value, label]) => ({ value, label }));
  if (current?.locale && !locales.some((l) => l.value === current.locale)) locales.push({ value: current.locale, label: current.locale });
  return {
    currencies: add(Intl.supportedValuesOf("currency"), current?.currency).map((c) => `${c} ${names.of(c) ?? ""}`.trim()),
    timezones: add(["UTC", ...Intl.supportedValuesOf("timeZone").map((t) => (t === "Asia/Calcutta" ? "Asia/Kolkata" : t))].filter((t, i, a) => a.indexOf(t) === i).sort(), current?.timezone),
    locales, months: Array.from({ length: 12 }, (_, i) => new Intl.DateTimeFormat("en", { month: "long", timeZone: "UTC" }).format(Date.UTC(2026, i, 1))),
  };
}
