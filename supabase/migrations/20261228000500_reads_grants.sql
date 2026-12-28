-- Read models. Every view and function here runs with the caller's own permissions, so RLS
-- decides which rows are counted: the same call gives an Admin the company and a seller their own work.

create view public.lead_list with (security_invoker = true) as
select l.*,
  least(100, coalesce(k.weight, 10)
    + (array_position(array['New Lead','Contacted','Qualified','Proposal Sent','Negotiation','Won','Lost'], l.stage) - 1) * 12
    + case when l.value >= s.high_value_lead_threshold then 10 else 0 end)::int as score,
  array_position(array['New Lead','Contacted','Qualified','Proposal Sent','Negotiation','Won','Lost'], l.stage) as stage_order
from public.leads l
join public.org_settings s on s.org_id = l.org_id
left join public.lookups k on k.org_id = l.org_id and k.kind = 'lead_source' and k.name = l.source;

create view public.job_list with (security_invoker = true) as
select j.*, st.name as stage, st.kind as stage_kind, st.position as stage_position,
  (j.due_on is not null and st.kind <> 'completed' and j.due_on < app.today(j.org_id)) as overdue
from public.jobs j join public.job_stages st on st.id = j.stage_id;

create view public.sale_list with (security_invoker = true) as
select s.*, j.id as job_id, j.code as job_code, j.stage, j.stage_kind, j.progress, j.overdue
from public.sales s left join public.job_list j on j.sale_id = s.id;

create view public.quote_list with (security_invoker = true) as
select q.*, l.code as lead_code, x.line_count, x.unsold_count,
  (q.status = 'Sent' and q.valid_until < app.today(q.org_id)) as expired
from public.quotes q
left join public.leads l on l.id = q.lead_id
cross join lateral (select count(*)::int as line_count, count(*) filter (where sale_id is null)::int as unsold_count
  from public.quote_lines where quote_id = q.id) x;

create view public.customer_list with (security_invoker = true) as
select c.*, x.sale_count, x.billed, x.pending, x.last_sale_on
from public.customers c
cross join lateral (select count(*)::int as sale_count, coalesce(sum(grand_total), 0) as billed, coalesce(sum(amount_pending), 0) as pending,
  max(sold_on) as last_sale_on from public.sales where customer_id = c.id) x;

create view public.task_list with (security_invoker = true) as
select t.*, l.code as lead_code, l.name as lead_name,
  case when t.done then 'Completed' when t.due_on < app.today(t.org_id) then 'Overdue'
       when t.due_on = app.today(t.org_id) then 'Today' else 'Upcoming' end as state
from public.tasks t left join public.leads l on l.id = t.lead_id;

revoke all on public.lead_list, public.job_list, public.sale_list, public.quote_list, public.customer_list, public.task_list from public, anon, authenticated;
grant select on public.lead_list, public.job_list, public.sale_list, public.quote_list, public.customer_list, public.task_list to authenticated, service_role;

-- ---------------------------------------------------------------- dashboard and reports

create function public.dashboard() returns jsonb
language sql stable security invoker set search_path = '' as $$
  with d as (select app.today(app.org_id()) as today),
  sale as (select s.*, date_trunc('month', s.sold_on) = date_trunc('month', d.today) as this_month,
      date_trunc('year', s.sold_on) = date_trunc('year', d.today) as this_year, s.sold_on = d.today as is_today,
      s.sold_on > d.today - 7 and s.sold_on <= d.today as this_week from public.sales s, d)
  select jsonb_build_object(
    'today', (select today from d),
    'sales', (select jsonb_build_object(
        'today', coalesce(sum(grand_total) filter (where is_today), 0), 'week', coalesce(sum(grand_total) filter (where this_week), 0),
        'month', coalesce(sum(grand_total) filter (where this_month), 0), 'year', coalesce(sum(grand_total) filter (where this_year), 0),
        'total', coalesce(sum(grand_total), 0), 'taxable', coalesce(sum(taxable), 0), 'count', count(*), 'month_count', count(*) filter (where this_month),
        'unpaid', count(*) filter (where amount_pending > 0), 'received', coalesce(sum(amount_paid), 0), 'pending', coalesce(sum(amount_pending), 0)) from sale),
    'jobs', (select jsonb_build_object('total', count(*), 'completed', count(*) filter (where stage_kind = 'completed'),
        'open', count(*) filter (where stage_kind <> 'completed'), 'unassigned', count(*) filter (where assigned_to is null and stage_kind <> 'completed'),
        'correction', count(*) filter (where stage_kind = 'correction'), 'newly_assigned', count(*) filter (where stage_kind = 'assigned'),
        'in_operations', count(*) filter (where stage_kind not in ('new', 'submitted', 'correction', 'completed')),
        'overdue', count(*) filter (where overdue), 'assigned_today', count(*) filter (where started_on = (select today from d))) from public.job_list),
    'stages', (select coalesce(jsonb_agg(jsonb_build_object('id', st.id, 'name', st.name, 'kind', st.kind, 'count', n) order by st.position), '[]')
        from (select st.*, (select count(*) from public.jobs j where j.stage_id = st.id) as n from public.job_stages st) st where not st.archived or n > 0),
    'expenses', (select jsonb_build_object('approved', coalesce(sum(total) filter (where status = 'Approved'), 0), 'approved_net', coalesce(sum(amount) filter (where status = 'Approved'), 0),
        'pending', coalesce(sum(total) filter (where status = 'Pending'), 0), 'pending_count', count(*) filter (where status = 'Pending')) from public.expenses),
    'leads', (select jsonb_build_object('total', count(*), 'won', count(*) filter (where stage = 'Won'), 'lost', count(*) filter (where stage = 'Lost'),
        'pipeline', coalesce(sum(value) filter (where stage not in ('Won', 'Lost')), 0), 'won_value', coalesce(sum(value) filter (where stage = 'Won'), 0),
        'hot', count(*) filter (where score >= 60 and stage not in ('Won', 'Lost'))) from public.lead_list),
    'lead_stages', (select coalesce(jsonb_object_agg(stage, n), '{}') from (select stage, count(*) as n from public.leads group by stage) x),
    'quotes', (select jsonb_build_object('total', count(*), 'sent', count(*) filter (where status = 'Sent'), 'won', count(*) filter (where status in ('Accepted', 'Converted')),
        'open_value', coalesce(sum(grand_total) filter (where status in ('Draft', 'Sent')), 0), 'to_convert', count(*) filter (where status = 'Accepted' and unsold_count > 0)) from public.quote_list),
    'tasks', (select jsonb_build_object('today', count(*) filter (where state = 'Today'), 'overdue', count(*) filter (where state = 'Overdue'),
        'pending', count(*) filter (where not done), 'completed', count(*) filter (where done)) from public.task_list),
    'overdue_by_member', (select coalesce(jsonb_object_agg(assigned_to, n), '{}') from (select assigned_to, count(*) as n from public.task_list where state = 'Overdue' group by 1) x),
    'by_member', (select coalesce(jsonb_agg(jsonb_build_object('id', owner_id, 'count', n, 'amount', a, 'month', m) order by a desc), '[]')
        from (select owner_id, count(*) n, sum(grand_total) a, coalesce(sum(grand_total) filter (where this_month), 0) m from sale group by 1) x),
    'top_services', (select coalesce(jsonb_agg(jsonb_build_object('name', service_name, 'amount', a, 'count', n) order by a desc), '[]')
        from (select service_name, sum(grand_total) a, count(*) n from sale group by 1 order by 2 desc limit 5) x),
    'months', (select coalesce(jsonb_agg(jsonb_build_object('month', to_char(m, 'YYYY-MM'), 'amount',
        (select coalesce(sum(grand_total), 0) from public.sales where date_trunc('month', sold_on) = m)) order by m), '[]')
        from (select generate_series(date_trunc('month', (select today from d)) - interval '11 months', date_trunc('month', (select today from d)), interval '1 month') m) x)
  )
$$;

create function public.profit_and_loss(p_from date, p_to date) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'sales', (select jsonb_build_object('gross', coalesce(sum(grand_total), 0), 'taxable', coalesce(sum(taxable), 0), 'tax', coalesce(sum(tax_total), 0),
        'discounts', coalesce(sum(discount), 0), 'count', count(*)) from public.sales where (p_from is null or sold_on >= p_from) and (p_to is null or sold_on <= p_to)),
    'expenses', (select jsonb_build_object('approved', coalesce(sum(total) filter (where status = 'Approved'), 0),
        'approved_net', coalesce(sum(amount) filter (where status = 'Approved'), 0), 'pending', coalesce(sum(total) filter (where status = 'Pending'), 0),
        'count', count(*)) from public.expenses where (p_from is null or spent_on >= p_from) and (p_to is null or spent_on <= p_to)),
    'by_category', (select coalesce(jsonb_agg(jsonb_build_object('name', category, 'gross', g, 'net', n) order by g desc), '[]')
        from (select category, sum(total) g, sum(amount) n from public.expenses where status = 'Approved'
          and (p_from is null or spent_on >= p_from) and (p_to is null or spent_on <= p_to) group by 1) x))
$$;

create function public.sales_report(p_from date, p_to date) returns jsonb
language sql stable security invoker set search_path = '' as $$
  with sale as (select * from public.sales where (p_from is null or sold_on >= p_from) and (p_to is null or sold_on <= p_to))
  select jsonb_build_object('count', (select count(*) from sale), 'total', (select coalesce(sum(grand_total), 0) from sale),
    'by_service', (select coalesce(jsonb_agg(jsonb_build_object('name', service_name, 'amount', a, 'count', n) order by a desc), '[]')
      from (select service_name, sum(grand_total) a, count(*) n from sale group by 1) x),
    'by_method', (select coalesce(jsonb_agg(jsonb_build_object('name', payment_method, 'amount', a, 'count', n) order by a desc), '[]')
      from (select payment_method, sum(grand_total) a, count(*) n from sale group by 1) x))
$$;

create function public.catalogue_counts() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'member_sales', (select coalesce(jsonb_object_agg(owner_id, n), '{}') from (select owner_id, count(*) n from public.sales group by 1) x),
    'member_jobs', (select coalesce(jsonb_object_agg(assigned_to, n), '{}') from (select assigned_to, count(*) n from public.jobs where assigned_to is not null group by 1) x),
    'service_categories', (select coalesce(jsonb_agg(distinct category), '[]') from public.services))
$$;

-- ---------------------------------------------------------------- search

create function public.search_all(p_query text, p_limit int default 8)
returns table (kind text, id uuid, code text, title text, detail text)
language plpgsql stable security invoker set search_path = '' as $$
declare v text := '%' || replace(replace(replace(btrim(p_query), '\', '\\'), '%', '\%'), '_', '\_') || '%'; n int := least(greatest(p_limit, 1), 50);
begin
  if length(btrim(coalesce(p_query, ''))) < 2 then return; end if;
  return query
    (select 'sale', s.id, s.code, s.customer_name, s.service_name from public.sales s
      where concat_ws(' ', s.code, s.customer_name, s.customer_phone, s.service_code, s.service_name, to_char(s.sold_on, 'DD Mon YYYY'), (select m.full_name from public.member_directory() m where m.id = s.owner_id)) ilike v order by s.sold_at desc limit n)
    union all (select 'job', j.id, j.code, j.service_name, j.stage from public.job_list j
      where concat_ws(' ', j.code, j.service_name, (select m.full_name from public.member_directory() m where m.id = j.assigned_to)) ilike v order by j.updated_at desc limit n)
    union all (select 'lead', l.id, l.code, l.name, l.stage from public.leads l where concat_ws(' ', l.code, l.name, l.phone, l.interest) ilike v order by l.created_at desc limit n)
    union all (select 'customer', c.id, c.code, c.name, c.phone from public.customers c where concat_ws(' ', c.code, c.name, c.phone, c.email) ilike v order by c.created_at desc limit n)
    union all (select 'quote', q.id, q.code, q.customer_name, q.status from public.quotes q where concat_ws(' ', q.code, q.customer_name, q.phone) ilike v order by q.created_at desc limit n)
    union all (select 'expense', e.id, e.code, e.vendor, e.category from public.expenses e where concat_ws(' ', e.code, e.category, e.vendor, to_char(e.spent_on, 'DD Mon YYYY')) ilike v order by e.spent_on desc limit n)
    union all (select 'service', s.id, s.code, s.name, s.category from public.services s where concat_ws(' ', s.code, s.name, s.category) ilike v order by s.name limit n)
    union all (select 'member', m.id, initcap(m.role::text), m.full_name, m.email from public.profiles m
      where m.org_id = app.org_id() and app.role() = 'admin' and concat_ws(' ', m.full_name, m.email, m.role::text) ilike v order by m.full_name limit n);
end $$;

-- ---------------------------------------------------------------- alerts (Admin)

create function public.alert_feed(p_limit int default 100)
returns table (key text, severity text, record_kind text, record_id uuid, code text, detail text, amount numeric, happened_at timestamptz)
language sql stable security invoker set search_path = '' as $$
  with s as (select * from public.org_settings where app.role() = 'admin'),
  a as (
    select 'newSale' as key, 'info' as severity, 'job' as record_kind, j.id as record_id, j.sale_code as code, j.service_name as detail, null::numeric as amount, j.updated_at as happened_at
      from public.job_list j where j.stage_kind = 'new'
    union all select 'newAssignment', 'info', 'job', j.id, j.code, j.service_name, null, j.updated_at from public.job_list j where j.stage_kind = 'assigned'
    union all select 'correction', 'danger', 'job', j.id, j.code,
        coalesce((select r.body from public.job_remarks r where r.job_id = j.id order by r.created_at desc limit 1), j.service_name), null, j.updated_at
      from public.job_list j where j.stage_kind = 'correction'
    union all select 'completed', 'good', 'job', j.id, j.code, j.service_name, null, j.updated_at from public.job_list j where j.stage_kind = 'completed'
    union all select 'overdue', 'danger', 'job', j.id, j.code, j.service_name, null, j.updated_at from public.job_list j where j.overdue
    union all select 'missing', 'warn', 'job', j.id, j.code,
        (select string_agg(c.label, ', ' order by c.position) from public.job_checklist c where c.job_id = j.id and c.status = 'Missing'), null, j.updated_at
      from public.job_list j where exists (select 1 from public.job_checklist c where c.job_id = j.id and c.status = 'Missing')
    union all select 'expensePending', 'warn', 'expense', e.id, e.code, e.category, e.total, e.created_at from public.expenses e where e.status = 'Pending'
    union all select 'large', 'warn', 'expense', e.id, e.code, e.vendor, e.total, e.created_at from public.expenses e, s where e.amount > s.large_expense_threshold
    union all select 'paymentPending', 'warn', 'sale', x.id, x.code, x.customer_name, x.amount_pending, x.sold_at from public.sales x where x.amount_pending > 0
    union all select 'target', 'warn', 'member', p.id, p.full_name, round(g.got / p.monthly_target * 100) || '% of monthly target', p.monthly_target, now()
      from public.profiles p cross join lateral (select coalesce(sum(x.grand_total), 0) as got from public.sales x
        where x.owner_id = p.id and date_trunc('month', x.sold_on) = date_trunc('month', app.today(p.org_id))) g
      where p.role = 'sales' and p.active and p.monthly_target > 0 and g.got < p.monthly_target * 0.5)
  select a.* from a, s where coalesce((s.alerts->>a.key)::boolean, true) order by a.happened_at desc limit least(greatest(p_limit, 1), 500)
$$;

-- ---------------------------------------------------------------- indexes for search and duplicate checks

create index leads_name_idx on public.leads (org_id, lower(name));
create index leads_phone_idx on public.leads (org_id, app.norm_phone(phone));
create index customers_name_idx on public.customers (org_id, lower(name));
create index customers_phone_idx on public.customers (org_id, app.norm_phone(phone));
create index sales_name_idx on public.sales (org_id, lower(customer_name));
create index sales_phone_idx on public.sales (org_id, app.norm_phone(customer_phone));
create index sales_pending_idx on public.sales (org_id, sold_at desc) where amount_paid < grand_total;

-- ---------------------------------------------------------------- function grants: closed by default

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
           where n.nspname in ('public', 'app') and pg_catalog.pg_get_userbyid(p.proowner) = current_user loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
end $$;

-- Needed inside policies and views.
grant execute on function app.org_id(), app.role(), app.today(uuid), app.path_attached(text) to authenticated;

grant execute on function
  public.save_settings(jsonb), public.save_document_lists(text[], text[]), public.set_alert(text, boolean), public.set_automation(text, boolean),
  public.save_lookup(uuid, public.lookup_kind, text, int), public.remove_lookup(uuid), public.save_stage(uuid, text), public.move_stage(uuid, boolean), public.remove_stage(uuid),
  public.register_member(uuid, text, public.app_role, numeric), public.update_member(uuid, text, public.app_role, numeric), public.set_member_active(uuid, boolean),
  public.remove_member(uuid), public.require_password_change(uuid), public.member_directory(),
  public.save_service(uuid, jsonb), public.import_services(jsonb), public.save_scheme(uuid, jsonb), public.set_scheme_active(uuid, boolean),
  public.create_lead(jsonb, boolean), public.update_lead(uuid, jsonb), public.change_lead_stage(uuid, text), public.reassign_lead(uuid, uuid),
  public.update_customer(uuid, text, text, text), public.add_customer_note(uuid, text),
  public.save_task(uuid, jsonb), public.set_task_done(uuid, boolean), public.delete_task(uuid),
  public.save_quote(uuid, jsonb), public.set_quote_status(uuid, text), public.delete_quote(uuid),
  public.create_sale(jsonb), public.record_payment(uuid, uuid, numeric, text, text),
  public.assign_job(uuid, uuid), public.update_job(uuid, uuid, int, text, jsonb), public.request_correction(uuid, text), public.complete_job(uuid),
  public.set_checklist_status(uuid, text), public.submit_correction(uuid, jsonb),
  public.save_expense(uuid, jsonb), public.approve_expense(uuid), public.delete_expense(uuid),
  public.log_download(text, uuid), public.ai_take_turn(),
  public.dashboard(), public.profit_and_loss(date, date), public.sales_report(date, date), public.catalogue_counts(), public.search_all(text, int), public.alert_feed(int)
to authenticated;

-- Server only.
revoke all on function public.bootstrap_company(uuid, text, text), public.clear_password_flag(uuid) from public, anon, authenticated;
grant execute on function public.bootstrap_company(uuid, text, text), public.clear_password_flag(uuid) to service_role;
