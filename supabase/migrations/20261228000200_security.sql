-- Identity helpers, Row Level Security and storage policies.

-- These three return nothing for a deactivated member, for someone who still has to replace
-- a temporary password, and for an auth user with no profile. Every policy depends on them,
-- so all of those people see no data at all, whatever client they use.
create function app.org_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select org_id from public.profiles
  where id = auth.uid() and active and not must_change_password
$$;

create function app.role() returns public.app_role
language sql stable security definer set search_path = '' as $$
  select role from public.profiles
  where id = auth.uid() and active and not must_change_password
$$;

create function app.path_attached(p_path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.documents where path = p_path)
$$;

grant execute on function app.org_id(), app.role(), app.path_attached(text) to authenticated;

do $$
declare t text;
begin
  foreach t in array array[
    'organizations','org_settings','profiles','lookups','job_stages','services','schemes','leads',
    'customers','customer_notes','quotes','quote_lines','sales','payments','jobs','job_checklist',
    'job_remarks','job_events','expenses','documents','tasks','audit_log'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;

alter table app.counters enable row level security;
alter table app.ai_requests enable row level security;

-- ---------------------------------------------------------------- read policies

create policy read_own_org on public.organizations for select to authenticated
  using (id = (select app.org_id()));

create policy read_settings on public.org_settings for select to authenticated
  using (org_id = (select app.org_id()));

-- A member can always read their own row: it is how the app learns that a password change is due.
create policy read_profiles on public.profiles for select to authenticated
  using (id = (select auth.uid())
    or (org_id = (select app.org_id()) and (select app.role()) = 'admin'));

create policy read_lookups on public.lookups for select to authenticated
  using (org_id = (select app.org_id()));

create policy read_stages on public.job_stages for select to authenticated
  using (org_id = (select app.org_id()));

create policy read_services on public.services for select to authenticated
  using (org_id = (select app.org_id()) and (select app.role()) in ('admin', 'sales'));

create policy read_schemes on public.schemes for select to authenticated
  using (org_id = (select app.org_id()) and (select app.role()) = 'admin');

create policy read_leads on public.leads for select to authenticated
  using (org_id = (select app.org_id()) and (
    (select app.role()) = 'admin'
    or ((select app.role()) = 'sales' and owner_id = (select auth.uid()))));

create policy read_quotes on public.quotes for select to authenticated
  using (org_id = (select app.org_id()) and (
    (select app.role()) = 'admin'
    or ((select app.role()) = 'sales' and owner_id = (select auth.uid()))));

create policy read_quote_lines on public.quote_lines for select to authenticated
  using (org_id = (select app.org_id())
    and exists (select 1 from public.quotes q where q.id = quote_id));

create policy read_sales on public.sales for select to authenticated
  using (org_id = (select app.org_id()) and (
    (select app.role()) = 'admin'
    or ((select app.role()) = 'sales' and owner_id = (select auth.uid()))));

create policy read_payments on public.payments for select to authenticated
  using (org_id = (select app.org_id())
    and exists (select 1 from public.sales s where s.id = sale_id));

create policy read_customers on public.customers for select to authenticated
  using (org_id = (select app.org_id()) and (
    (select app.role()) = 'admin'
    or ((select app.role()) = 'sales' and (
      owner_id = (select auth.uid())
      or exists (select 1 from public.sales s
                 where s.customer_id = customers.id and s.owner_id = (select auth.uid()))))));

create policy read_customer_notes on public.customer_notes for select to authenticated
  using (org_id = (select app.org_id())
    and exists (select 1 from public.customers c where c.id = customer_id));

create policy read_jobs on public.jobs for select to authenticated
  using (org_id = (select app.org_id()) and (
    (select app.role()) = 'admin'
    or ((select app.role()) = 'operations' and assigned_to = (select auth.uid()))
    or ((select app.role()) = 'sales' and sales_owner_id = (select auth.uid()))));

create policy read_job_checklist on public.job_checklist for select to authenticated
  using (org_id = (select app.org_id())
    and exists (select 1 from public.jobs j where j.id = job_id));

create policy read_job_remarks on public.job_remarks for select to authenticated
  using (org_id = (select app.org_id())
    and exists (select 1 from public.jobs j where j.id = job_id));

create policy read_job_events on public.job_events for select to authenticated
  using (org_id = (select app.org_id())
    and exists (select 1 from public.jobs j where j.id = job_id));

create policy read_expenses on public.expenses for select to authenticated
  using (org_id = (select app.org_id()) and (select app.role()) = 'admin');

-- Sale files follow the job: the Admin, the seller and the assigned operations member.
create policy read_documents on public.documents for select to authenticated
  using (org_id = (select app.org_id()) and (
    (select app.role()) = 'admin'
    or (sale_id is not null and exists (select 1 from public.jobs j where j.sale_id = documents.sale_id))));

create policy read_tasks on public.tasks for select to authenticated
  using (org_id = (select app.org_id()) and (
    (select app.role()) = 'admin'
    or ((select app.role()) = 'sales' and assigned_to = (select auth.uid()))));

create policy read_audit on public.audit_log for select to authenticated
  using (org_id = (select app.org_id()) and (select app.role()) = 'admin');

-- ---------------------------------------------------------------- file storage

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('documents', 'documents', false, 10485760, array['application/pdf', 'image/jpeg', 'image/png'])
on conflict (id) do update set public = false,
  file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Upload only into your own folder: <company>/<member>/<file>.
create policy documents_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'documents'
    and (storage.foldername(name))[1] = (select app.org_id())::text
    and (storage.foldername(name))[2] = (select auth.uid())::text);

-- Once attached to a record, a file is visible to exactly the people who can see that record.
create policy documents_read on storage.objects for select to authenticated
  using (bucket_id = 'documents' and (select app.org_id()) is not null and (
    exists (select 1 from public.documents d where d.path = objects.name)
    or (owner_id = (select auth.uid())::text and not app.path_attached(objects.name))));

-- A member may discard an upload that was never attached. Attached files are permanent.
create policy documents_discard on storage.objects for delete to authenticated
  using (bucket_id = 'documents' and (select app.org_id()) is not null
    and owner_id = (select auth.uid())::text and not app.path_attached(objects.name));
