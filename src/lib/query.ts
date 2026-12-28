export type Search = Promise<Record<string, string | string[] | undefined>>;
export const PAGE_SIZE = 25;

export async function params(search: Search) {
  const raw = await search;
  const get = (key: string) => { const v = raw[key]; return ((Array.isArray(v) ? v[0] : v) ?? "").trim().slice(0, 200); };
  const pageNo = Math.min(100000, Math.max(1, Math.trunc(Number(get("page"))) || 1));
  /** A record id from the address, or nothing when it is not one. */
  const getId = (key: string) => (isUuid(get(key)) ? get(key) : "");
  return { get, getId, page: pageNo, from: (pageNo - 1) * PAGE_SIZE, to: pageNo * PAGE_SIZE - 1 };
}

/** "field" or "-field", limited to the columns the page allows. */
export function sorting(value: string, allowed: string[], fallback: string) {
  const v = allowed.includes(value.replace(/^-/, "")) ? value : fallback;
  return { column: v.replace(/^-/, ""), ascending: !v.startsWith("-") };
}

/** Builds an OR filter from typed text. Quoting keeps commas, dots and brackets from becoming syntax. */
export function matchAny(columns: string[], text: string) {
  const pattern = `%${text.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  const quoted = `"${pattern.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
  return columns.map((c) => `${c}.ilike.${quoted}`).join(",");
}
export const isUuid = (v: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
