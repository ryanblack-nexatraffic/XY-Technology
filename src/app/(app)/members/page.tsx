import type { Metadata } from "next";
import { DataTable, hrefWith } from "@/components/data-table";
import { MemberMenu, NewMemberButton } from "@/components/features/members";
import { Filters } from "@/components/filters";
import { Segmented } from "@/components/segmented";
import { Badge, Card, Empty, PageHeader } from "@/components/ui";
import { matchAny, params, sorting, type Search } from "@/lib/query";
import { page, read, readPage } from "@/lib/session";
import { ROLE_LABEL, type Profile, type Role } from "@/lib/types";

export const metadata: Metadata = { title: "Members" };

export default async function MembersPage({ searchParams }: { searchParams: Search }) {
  const s = await page("admin");
  const { get, page: pageNo, from, to } = await params(searchParams);
  const query = { role: get("role"), q: get("q"), status: get("status"), sort: get("sort") };
  let q = s.client.from("profiles").select("*", { count: "exact" });
  if (query.role in ROLE_LABEL) q = q.eq("role", query.role);
  if (query.q) q = q.or(matchAny(["full_name", "email"], query.q));
  if (query.status) q = q.eq("active", query.status === "Active");
  const order = sorting(query.sort, ["full_name", "role", "monthly_target", "created_at"], "full_name");
  const [rows, counts] = await Promise.all([readPage<Profile>(q.order(order.column, { ascending: order.ascending }).order("id").range(from, to)), read<{ member_sales: Record<string, number>; member_jobs: Record<string, number> }>(s.client.rpc("catalogue_counts"))]);
  const tab = (role: string, label: string) => ({ href: hrefWith("/members", query, { role }), label, active: query.role === role, count: s.members.filter((m) => !role || m.role === role).length });
  return (
    <>
      <PageHeader title="Members" description="Create accounts, set roles and targets, and control who can sign in."><NewMemberButton /></PageHeader>
      <Card flush>
        <div className="px-3 pt-3"><Segmented label="Role" items={[tab("", "All"), ...(Object.keys(ROLE_LABEL) as Role[]).map((r) => tab(r, ROLE_LABEL[r]))]} /></div>
        <Filters search="Search members" keep={["role"]} choices={[{ name: "status", label: "Status", options: ["Active", "Inactive"].map((v) => ({ value: v, label: v })) }]} />
        <DataTable rows={rows.rows} caption="Members" empty={<Empty title="No members here">Try a different search, or add a member.</Empty>} nav={{ path: "/members", query, sort: query.sort || "full_name", page: pageNo, total: rows.total }}
          columns={[
            { key: "name", header: "Member", sort: "full_name", cell: (m) => <span className="font-medium">{m.full_name}{m.id === s.user.id && <span className="font-normal text-muted"> (you)</span>}<span className="block text-xs font-normal text-muted [overflow-wrap:anywhere]">{m.email}</span></span> },
            { key: "role", header: "Role", sort: "role", cell: (m) => ROLE_LABEL[m.role] },
            { key: "sales", header: "Sales", align: "right", cell: (m) => (m.role === "sales" || counts.member_sales[m.id] ? counts.member_sales[m.id] ?? 0 : null) },
            { key: "jobs", header: "Jobs", align: "right", cell: (m) => (m.role === "operations" || counts.member_jobs[m.id] ? counts.member_jobs[m.id] ?? 0 : null) },
            { key: "target", header: "Monthly target", sort: "monthly_target", align: "right", cell: (m) => (m.role === "sales" ? (m.monthly_target ? s.format.money(m.monthly_target) : <span className="text-muted">Not set</span>) : null) },
            { key: "status", header: "Status", cell: (m) => <span className="inline-flex flex-wrap gap-1.5"><Badge tone={m.active ? "good" : "neutral"}>{m.active ? "Active" : "Inactive"}</Badge>{m.active && m.must_change_password && <Badge tone="warn">First sign-in pending</Badge>}</span> },
            { key: "actions", header: "", cell: (m) => <span className="flex justify-end"><MemberMenu member={m} /></span> },
          ]} />
      </Card>
    </>
  );
}
