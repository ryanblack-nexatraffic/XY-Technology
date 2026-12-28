"use client";
import { splitTax } from "@/lib/calc";
import { useApp } from "../app-context";

export function Totals({ gross, discount, taxable, tax, rate, total }: { gross: number; discount: number; taxable: number; tax: number; rate: number | null; total: number }) {
  const { format, settings } = useApp();
  const lines = splitTax(tax, rate, settings.tax_label ?? "Tax", settings.tax_components, settings.money_decimals ?? 2);
  const row = (label: string, value: number, strong?: boolean) => (
    <div key={label} className={strong ? "flex justify-between gap-4 border-t border-line pt-3 text-base font-semibold" : "flex justify-between gap-4 text-[13px]"}><dt className={strong ? "" : "text-muted"}>{label}</dt><dd className="tabular-nums">{format.money(value)}</dd></div>
  );
  return (
    <dl className="space-y-2" aria-live="polite">
      {row("Price", gross)}{discount > 0 && row("Discount", -discount)}{row("Taxable amount", taxable)}
      {lines.map((l) => row(l.rate === null ? l.label : `${l.label} at ${l.rate}%`, l.amount))}
      {row("Grand total", total, true)}
    </dl>
  );
}
