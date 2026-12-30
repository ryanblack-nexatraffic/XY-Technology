import { describe, expect, it } from "vitest";
import { auditText } from "@/lib/rules";
import { contactLinks, dateRange, lineTotals, profit, round, splitTax } from "@/lib/calc";
import { parseServices, toCsv } from "@/lib/csv";
import { makeFormat, todayIn } from "@/lib/format";
import { hitHref, NAV } from "@/lib/nav";

describe("money", () => {
  it("rounds halves away from zero, like the database", () => {
    expect(round(1.005, 2)).toBe(1.01); expect(round(2.5, 0)).toBe(3); expect(round(-2.5, 0)).toBe(-3); expect(round(0.1 + 0.2, 2)).toBe(0.3); expect(Object.is(round(-0.001, 0), 0)).toBe(true);
  });
  it("taxes the price after the discount", () => {
    expect(lineTotals(10000, 1, 500, 18, 0)).toEqual({ taxable: 9500, tax: 1710, total: 11210 });
    expect(lineTotals(99.99, 3, 0, 5, 2)).toEqual({ taxable: 299.97, tax: 15, total: 314.97 });
  });
  it("splits tax without losing a unit", () => {
    const parts = [{ label: "CGST", share: 50 }, { label: "SGST", share: 50 }];
    expect(splitTax(4411, 18, "GST", parts, 0)).toEqual([{ label: "CGST", rate: 9, amount: 2206 }, { label: "SGST", rate: 9, amount: 2205 }]);
    expect(splitTax(100, 20, "VAT", [], 2)).toEqual([{ label: "VAT", rate: 20, amount: 100 }]);
  });
  it("follows the Profit & Loss tax setting", () => {
    const sales = { gross: 1180, taxable: 1000 }, spent = { approved: 236, approved_net: 200 };
    expect(profit(sales, spent, true).result).toBe(944); expect(profit(sales, spent, false).result).toBe(800); expect(profit({ gross: 0, taxable: 0 }, spent, true).margin).toBe(0);
  });
  it("shows amounts in the company's own currency and format", () => {
    const make = (currency_code: string, number_locale: string, money_decimals: number) => makeFormat({ currency_code, number_locale, money_decimals, timezone: "UTC" });
    expect(make("INR", "en-IN", 0).money(1234567)).toBe("₹12,34,567"); expect(make("USD", "en-US", 2).money(1234.5)).toBe("$1,234.50"); expect(make("EUR", "de-DE", 2).money(1234.5)).toMatch(/^1\.234,50\s€$/);
  });
});

describe("dates", () => {
  it("covers financial years that start in any month", () => {
    expect(dateRange("fy", "2026-12-28", 4)).toEqual({ from: "2026-04-01", to: "2026-12-28" });
    expect(dateRange("fy", "2027-03-31", 4).from).toBe("2026-04-01"); expect(dateRange("fy", "2027-01-01", 1).from).toBe("2027-01-01");
  });
  it("handles month and year edges", () => {
    expect(dateRange("lastmonth", "2028-03-31", 4)).toEqual({ from: "2028-02-01", to: "2028-02-29" }); expect(dateRange("lastmonth", "2027-01-05", 4)).toEqual({ from: "2026-12-01", to: "2026-12-31" });
    expect(dateRange("week", "2027-01-02", 4).from).toBe("2026-12-27"); expect(dateRange("custom", "2027-01-02", 4, "nonsense", "2026-02-01")).toEqual({ from: null, to: "2026-02-01" });
  });
  it("uses the company's time zone for today", () => expect(todayIn("Asia/Kolkata")).toMatch(/^\d{4}-\d{2}-\d{2}$/));
});

describe("links", () => {
  it("builds call and WhatsApp links only from complete numbers", () => {
    expect(contactLinks("98765 43210", "91")).toEqual({ tel: "tel:+919876543210", whatsapp: "https://wa.me/919876543210" }); expect(contactLinks("+44 20 7946 0958", "91")?.whatsapp).toBe("https://wa.me/442079460958");
    expect(contactLinks("98765 43210", null)?.whatsapp).toBeNull(); expect(contactLinks("12345", "91")).toBeNull();
  });
  it("never sends a role to a page it cannot open", () => {
    const pages = (role: "sales" | "operations") => NAV[role].flatMap((g) => g.items.map((i) => i.href));
    for (const kind of ["sale", "job", "lead", "customer", "quote", "service", "expense", "member"]) {
      const href = hitHref({ kind, id: "x", code: "C", title: "T" }, "operations"); expect(href === null || href.startsWith("/operations/")).toBe(true);
    }
    expect(pages("operations")).toEqual(["/dashboard", "/operations"]); expect(hitHref({ kind: "expense", id: "x", code: "C", title: "T" }, "sales")).toBeNull();
  });
});

describe("CSV", () => {
  it("reads quoted cells and reports bad lines", () => {
    const r = parseServices('code,name,category,price,gst,sac,expectedDays\nA1,"Logo, set",Design,"1,500",,998,\nA1,Twice,,5,,,\nB2,No price,,,,,\n,Nameless,,5,,,', 18);
    expect(r.rows).toEqual([{ code: "A1", name: "Logo, set", category: "Design", price: 1500, tax_rate: 18, tax_code: "998", expected_days: 5 }]); expect(r.errors).toHaveLength(3);
  });
  it("never lets a cell run as a formula", () => expect(toCsv([["=1+1", "+91 1", "a,b", 5]])).toBe("\uFEFF'=1+1,'+91 1,\"a,b\",5"));
});

describe("audit log wording", () => {
  it("shows settings by the names used on screen", () => {
    expect(auditText({ record_ref: "Alert newSale", old_value: "true", new_value: "false" })).toEqual({ record: "Alert: New sale submitted", before: "On", after: "Off" });
    expect(auditText({ record_ref: "lead_source", old_value: "", new_value: "+Fair" })).toEqual({ record: "Lead sources", before: "", after: "+Fair" });
    expect(auditText({ record_ref: "XY-2026-00001", old_value: "", new_value: "true" })).toEqual({ record: "XY-2026-00001", before: "", after: "true" });
  });
});
