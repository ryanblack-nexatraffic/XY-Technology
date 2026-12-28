import type { Metadata } from "next";
import { Filters } from "@/components/filters";
import { Card, Empty, PageHeader, TextLink } from "@/components/ui";
import { hitHref, KIND_LABEL, type SearchHit } from "@/lib/nav";
import { params, type Search } from "@/lib/query";
import { page, read } from "@/lib/session";

export const metadata: Metadata = { title: "Search" };

export default async function SearchPage({ searchParams }: { searchParams: Search }) {
  const s = await page();
  const q = (await params(searchParams)).get("q").slice(0, 100);
  const hits = q.length >= 2 ? (await read<SearchHit[]>(s.client.rpc("search_all", { p_query: q, p_limit: 25 }))).map((h) => ({ ...h, href: hitHref(h, s.user.role) })).filter((h) => h.href) : [];
  const groups = Object.keys(KIND_LABEL).map((k) => ({ kind: k, hits: hits.filter((h) => h.kind === k) })).filter((g) => g.hits.length);
  return (
    <>
      <PageHeader title="Search" description="Find any record by name, phone, record number, service, member or date (for example 28 Dec 2026)." />
      <Card flush className="mb-5"><Filters search="Search everything" />{!groups.length && <Empty title={q.length < 2 ? "Type at least two characters" : `No records match "${q}"`}>{q.length < 2 ? undefined : "Check the spelling, or try part of the name."}</Empty>}</Card>
      <div className="grid gap-5 lg:grid-cols-2">
        {groups.map((g) => (
          <Card key={g.kind} title={KIND_LABEL[g.kind]} description={g.hits.length === 25 ? "First 25 matches" : `${g.hits.length} found`} className="self-start">
            <ul className="space-y-3">{g.hits.map((h) => <li key={h.id} className="min-w-0"><TextLink href={h.href!}>{h.title}</TextLink><span className="block text-[13px] text-muted [overflow-wrap:anywhere]">{[h.code, h.detail].filter(Boolean).join(", ")}</span></li>)}</ul>
          </Card>
        ))}
      </div>
    </>
  );
}
