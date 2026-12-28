/** RFC 4180 parsing: quoted fields, doubled quotes, line breaks inside quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  const src = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') quoted = false; else cell += ch;
    } else if (ch === '"' && cell === "") quoted = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.map((r) => r.map((c) => c.trim())).filter((r) => r.some(Boolean));
}

/** Text that a spreadsheet would run as a formula is prefixed so it stays text. */
export function toCsv(rows: (string | number)[][]) {
  const safe = (v: string | number) => {
    if (typeof v === "number") return String(v);
    const text = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
    return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  return "\uFEFF" + rows.map((r) => r.map(safe).join(",")).join("\r\n");
}

export type ServiceRow = { code: string; name: string; category: string; price: number; tax_rate: number; tax_code: string; expected_days: number };

/** Columns: code, name, category, price, gst (or tax), sac, expectedDays. A header row is optional. */
export function parseServices(text: string, defaultRate: number): { rows: ServiceRow[]; errors: string[] } {
  const all = parseCsv(text);
  const hasHeader = all[0]?.[0]?.toLowerCase() === "code";
  const rows: ServiceRow[] = [], errors: string[] = [], seen = new Set<string>();
  all.slice(hasHeader ? 1 : 0).forEach((r, i) => {
    const line = i + (hasHeader ? 2 : 1);
    const [code = "", name = "", category = "", price = "", tax = "", sac = "", days = ""] = r;
    const p = Number(price.replace(/,/g, "")), t = tax === "" ? defaultRate : Number(tax.replace("%", "")), d = days === "" ? 5 : Number(days);
    if (!code || !name) errors.push(`Line ${line}: code and name are required.`);
    else if (price === "" || !Number.isFinite(p) || p < 0) errors.push(`Line ${line} (${code}): "${price}" is not a valid price.`);
    else if (!Number.isFinite(t) || t < 0 || t > 100) errors.push(`Line ${line} (${code}): tax must be between 0 and 100.`);
    else if (!Number.isInteger(d) || d < 0 || d > 1000) errors.push(`Line ${line} (${code}): expected days must be a whole number.`);
    else if (seen.has(code.toUpperCase())) errors.push(`Line ${line}: code ${code} appears more than once.`);
    else { seen.add(code.toUpperCase()); rows.push({ code, name, category: category || "General", price: p, tax_rate: t, tax_code: sac, expected_days: d }); }
  });
  return { rows, errors };
}
