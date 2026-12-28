-- Write functions for leads, customers, tasks, quotations, sales, operations and expenses.
-- Each one checks the caller's role and ownership, locks what it changes, and commits as one unit.

-- ---------------------------------------------------------------- leads and customers

create function app.find_duplicate(me public.profiles, p_name text, p_phone text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare r record; v_name text := lower(btrim(p_name)); v_phone text := app.norm_phone(p_phone);
begin
  select * into r from (
    select 1 as pri, 'Lead' as kind, l.code, l.name, l.owner_id from public.leads l
      where l.org_id = me.org_id and (lower(l.name) = v_name or (v_phone is not null and app.norm_phone(l.phone) = v_phone))
    union all
    select 2, 'Customer', c.code, c.name, c.owner_id from public.customers c
      where c.org_id = me.org_id and (lower(c.name) = v_name or (v_phone is not null and app.norm_phone(c.phone) = v_phone))
    union all
    select 3, 'Customer', s.code, s.customer_name, s.owner_id from public.sales s
      where s.org_id = me.org_id and (lower(s.customer_name) = v_name or (v_phone is not null and app.norm_phone(s.customer_phone) = v_phone))
  ) x order by pri, (owner_id = me.id) desc limit 1;
  if r.kind is null then return null; end if;
  -- Someone else's record is reported without its name, code or owner.
  if me.role <> 'admin' and r.owner_id <> me.id then
    return jsonb_build_object('kind', r.kind, 'visible', false);
  end if;
  return jsonb_build_object('kind', r.kind, 'visible', true, 'code', r.code, 'name', r.name,
    'owner', (select full_name from public.profiles where id = r.owner_id));
end $$;

create function app.sales_member(p_org uuid, p_id uuid) returns public.profiles
language plpgsql stable security definer set search_path = '' as $$
declare v public.profiles;
begin
  select * into v from public.profiles where id = p_id and org_id = p_org and role = 'sales' and active;
  if v.id is null then perform app.fail('Choose an active sales member.'); end if;
  return v;
end $$;

create function app.lead_for(me public.profiles, p_id uuid) returns public.leads
language plpgsql security definer set search_path = '' as $$
declare v public.leads;
begin
  select * into v from public.leads where id = p_id and org_id = me.org_id for update;
  if v.id is null or (me.role <> 'admin' and v.owner_id <> me.id) then perform app.deny('This lead is not available to you.'); end if;
  return v;
end $$;

create function public.create_lead(p jsonb, p_force boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me public.profiles := app.me('admin', 'sales'); s public.org_settings; v_dup jsonb; v_owner uuid; v_id uuid; v_code text;
  v_name text := btrim(coalesce(p->>'name', '')); v_source text; v_service public.services; v_reps uuid[];
begin
  s := app.settings(me.org_id);
  if v_name = '' then perform app.fail('Name is required.'); end if;
  v_source := app.check_lookup(me.org_id, 'lead_source', p->>'source', 'lead source');
  if nullif(p->>'service_id', '') is not null then
    select * into v_service from public.services where id = (p->>'service_id')::uuid and org_id = me.org_id;
    if v_service.id is null then perform app.fail('Choose a valid service.'); end if;
  end if;

  if not (p_force and me.role = 'admin') then
    v_dup := app.find_duplicate(me, v_name, p->>'phone');
    if v_dup is not null then return jsonb_build_object('duplicate', v_dup); end if;
  end if;

  if me.role = 'sales' then
    v_owner := me.id;
  elsif nullif(p->>'owner_id', '') is not null then
    v_owner := (app.sales_member(me.org_id, (p->>'owner_id')::uuid)).id;
  else
    select array_agg(id order by created_at, id) into v_reps from public.profiles where org_id = me.org_id and role = 'sales' and active;
    if v_reps is null then perform app.fail('Add an active sales member first, so the lead has an owner.'); end if;
    v_owner := case when (s.automations->>'assign_leads')::boolean
      then v_reps[1 + ((app.next_number(me.org_id, 'lead-turn', 0)) % cardinality(v_reps))::int] else v_reps[1] end;
  end if;

  v_code := 'LD-' || app.next_number(me.org_id, 'lead', 1001);
  insert into public.leads (org_id, code, name, phone, source, service_id, interest, value, owner_id)
  values (me.org_id, v_code, v_name, btrim(coalesce(p->>'phone', '')), v_source, v_service.id, coalesce(v_service.name, ''),
    coalesce((p->>'value')::numeric, 0), v_owner) returning id into v_id;
  perform app.audit(me, 'Lead creation', v_code, '', v_name);
  return jsonb_build_object('id', v_id, 'code', v_code, 'owner', (select full_name from public.profiles where id = v_owner));
end $$;

create function public.update_lead(p_id uuid, p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare me public.profiles := app.me('admin', 'sales'); l public.leads; v_service public.services; v_name text := btrim(coalesce(p->>'name', '')); v_source text;
begin
  l := app.lead_for(me, p_id);
  if v_name = '' then perform app.fail('Name is required.'); end if;
  v_source := case when lower(p->>'source') = lower(l.source) then l.source else app.check_lookup(me.org_id, 'lead_source', p->>'source', 'lead source') end;
  if nullif(p->>'service_id', '') is not null then
    select * into v_service from public.services where id = (p->>'service_id')::uuid and org_id = me.org_id;
    if v_service.id is null then perform app.fail('Choose a valid service.'); end if;
  end if;
  update public.leads set name = v_name, phone = btrim(coalesce(p->>'phone', '')), source = v_source, service_id = v_service.id,
    interest = coalesce(v_service.name, ''), value = coalesce((p->>'value')::numeric, 0), updated_at = now() where id = p_id;
  perform app.audit(me, 'Lead edited', l.code, l.name, v_name);
end $$;

create function app.win_lead(me public.profiles, l public.leads) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare c public.customers; v_phone text := app.norm_phone(l.phone); v_code text; v_task text; s public.org_settings; v_owner_name text;
begin
  s := app.settings(me.org_id);
  select full_name into v_owner_name from public.profiles where id = l.owner_id;
  select * into c from public.customers x where x.org_id = l.org_id and x.owner_id = l.owner_id and (
      x.lead_id = l.id
      or (v_phone is not null and app.norm_phone(x.phone) = v_phone)
      or (lower(x.name) = lower(l.name) and (v_phone is null or app.norm_phone(x.phone) is null)))
    order by (x.lead_id = l.id) desc nulls last limit 1;
  if c.id is null then
    v_code := 'CU-' || app.next_number(me.org_id, 'customer', 1001);
    insert into public.customers (org_id, code, name, phone, owner_id, lead_id) values (l.org_id, v_code, l.name, l.phone, l.owner_id, l.id) returning * into c;
    perform app.audit(me, 'Customer creation', c.code, '', l.name);
  end if;
  if (s.automations->>'won_follow_up')::boolean then
    v_task := 'TK-' || app.next_number(me.org_id, 'task', 2001);
    insert into public.tasks (org_id, code, title, type, assigned_to, lead_id, due_on)
    values (l.org_id, v_task, left('Submit sale and collect documents: ' || l.name, 200), 'Follow-up', l.owner_id, l.id, app.today(l.org_id) + 1);
  end if;
  return jsonb_build_object('won', true, 'lead_id', l.id, 'customer', c.code, 'task', v_task, 'owner', v_owner_name, 'mine', l.owner_id = me.id);
end $$;

create function app.move_lead(me public.profiles, l public.leads, p_stage text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if l.stage = p_stage then return jsonb_build_object('won', false); end if;
  update public.leads set stage = p_stage, updated_at = now() where id = l.id;
  perform app.audit(me, 'Status change', l.code, l.stage, p_stage);
  if p_stage = 'Won' then return app.win_lead(me, l); end if;
  return jsonb_build_object('won', false);
end $$;

create function public.change_lead_stage(p_id uuid, p_stage text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me public.profiles := app.me('admin', 'sales');
begin
  if p_stage not in ('New Lead', 'Contacted', 'Qualified', 'Proposal Sent', 'Negotiation', 'Won', 'Lost') then perform app.fail('Unknown stage.'); end if;
  return app.move_lead(me, app.lead_for(me, p_id), p_stage);
end $$;

-- Moves the whole open deal, so the new owner can finish it.
create function public.reassign_lead(p_id uuid, p_owner uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me public.profiles := app.me('admin'); l public.leads; v_new public.profiles; v_old text;
begin
  l := app.lead_for(me, p_id);
  v_new := app.sales_member(me.org_id, p_owner);
  if v_new.id = l.owner_id then return; end if;
  select full_name into v_old from public.profiles where id = l.owner_id;
  update public.leads set owner_id = v_new.id, updated_at = now() where id = l.id;
  update public.tasks set assigned_to = v_new.id where lead_id = l.id and not done;
  update public.customers c set owner_id = v_new.id where c.lead_id = l.id and not exists (select 1 from public.sales s where s.customer_id = c.id);
  update public.quotes q set owner_id = v_new.id where q.lead_id = l.id and q.status in ('Draft', 'Sent', 'Accepted')
    and not exists (select 1 from public.quote_lines x where x.quote_id = q.id and x.sale_id is not null);
  perform app.audit(me, 'Lead reassigned', l.code, v_old, v_new.full_name);
end $$;

create function app.customer_for(me public.profiles, p_id uuid) returns public.customers
language plpgsql security definer set search_path = '' as $$
declare v public.customers;
begin
  select * into v from public.customers where id = p_id and org_id = me.org_id for update;
  if v.id is null or (me.role <> 'admin' and v.owner_id <> me.id
      and not exists (select 1 from public.sales where customer_id = p_id and owner_id = me.id)) then
    perform app.deny('This customer is not available to you.');
  end if;
  return v;
end $$;

create function public.update_customer(p_id uuid, p_name text, p_phone text, p_email text) returns void
language plpgsql security definer set search_path = '' as $$
declare me public.profiles := app.me('admin', 'sales'); c public.customers;
begin
  c := app.customer_for(me, p_id);
  if coalesce(btrim(p_name), '') = '' then perform app.fail('Name is required.'); end if;
  update public.customers set name = btrim(p_name), phone = btrim(coalesce(p_phone, '')), email = btrim(coalesce(p_email, '')) where id = p_id;
  perform app.audit(me, 'Customer edited', c.code, c.name, btrim(p_name));
end $$;

create function public.add_customer_note(p_id uuid, p_body text) returns void
language plpgsql security definer set search_path = '' as $$
declare me public.profiles := app.me('admin', 'sales'); c public.customers;
begin
  c := app.customer_for(me, p_id);
  if coalesce(btrim(p_body), '') = '' then perform app.fail('Write a note first.'); end if;
  insert into public.customer_notes (org_id, customer_id, body, author_id, author_name) values (me.org_id, c.id, btrim(p_body), me.id, me.full_name);
end $$;

-- ---------------------------------------------------------------- tasks

create function public.save_task(p_id uuid, p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare me public.profiles := app.me('admin', 'sales'); t public.tasks; v_title text := btrim(coalesce(p->>'title', '')); v_to uuid; v_due date;
begin
  if v_title = '' then perform app.fail('Title is required.'); end if;
  v_due := coalesce(nullif(p->>'due_on', '')::date, app.today(me.org_id));
  v_to := coalesce(nullif(p->>'assigned_to', '')::uuid, me.id);
  if me.role = 'sales' and v_to <> me.id then perform app.deny('Only an Admin can assign tasks to someone else.'); end if;
  if not exists (select 1 from public.profiles where id = v_to and org_id = me.org_id and active and role in ('admin', 'sales')) then
    perform app.fail('Choose an active Admin or sales member.');
  end if;
  if p_id is null then
    insert into public.tasks (org_id, code, title, type, assigned_to, due_on)
    values (me.org_id, 'TK-' || app.next_number(me.org_id, 'task', 2001), v_title, p->>'type', v_to, v_due);
    return;
  end if;
  select * into t from public.tasks where id = p_id and org_id = me.org_id for update;
  if t.id is null or (me.role <> 'admin' and t.assigned_to <> me.id) then perform app.deny('This task is not available to you.'); end if;
  update public.tasks set title = v_title, type = p->>'type', assigned_to = v_to, due_on = v_due where id = p_id;
  if t.assigned_to <> v_to then
    perform app.audit(me, 'Task reassigned', t.code, (select full_name from public.profiles where id = t.assigned_to), (select full_name from public.profiles where id = v_to));
  end if;
end $$;

create function public.set_task_done(p_id uuid, p_done boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me public.profiles := app.me('admin', 'sales');
begin
  update public.tasks set done = p_done where id = p_id and org_id = me.org_id and (me.role = 'admin' or assigned_to = me.id);
  if not found then perform app.deny('This task is not available to you.'); end if;
end $$;

create function public.delete_task(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me public.profiles := app.me('admin', 'sales'); t public.tasks;
begin
  delete from public.tasks where id = p_id and org_id = me.org_id and (me.role = 'admin' or assigned_to = me.id) returning * into t;
  if t.id is null then perform app.deny('This task is not available to you.'); end if;
  perform app.audit(me, 'Task deleted', t.code, t.title, '');
end $$;

-- ---------------------------------------------------------------- quotations

create function app.quote_for(me public.profiles, p_id uuid) returns public.quotes
language plpgsql security definer set search_path = '' as $$
declare v public.quotes;
begin
  select * into v from public.quotes where id = p_id and org_id = me.org_id for update;
  if v.id is null or (me.role <> 'admin' and v.owner_id <> me.id) then perform app.deny('This quotation is not available to you.'); end if;
  return v;
end $$;

create function app.check_line(p_price numeric, p_qty int, p_discount numeric) returns void
language plpgsql set search_path = '' as $$
begin
  if p_qty is null or p_qty not between 1 and 100000 then perform app.fail('Quantity must be a whole number of 1 or more.'); end if;
  if p_discount < 0 then perform app.fail('Discount cannot be negative.'); end if;
  if p_discount > p_price * p_qty then perform app.fail('Discount cannot be more than the price.'); end if;
end $$;

create function public.save_quote(p_id uuid, p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me public.profiles := app.me('admin', 'sales'); s public.org_settings; q public.quotes; l public.leads; v_owner uuid; v_id uuid; v_code text;
  v_name text := btrim(coalesce(p->>'customer_name', '')); v_days int := coalesce((p->>'valid_days')::int, 15); v_today date;
  ln jsonb; i int := 0; sv public.services; o public.quote_lines; v_old public.quote_lines[]; v_price numeric; v_rate numeric; v_qty int; v_disc numeric; v_tx numeric; v_tax numeric;
  v_sum_tx numeric := 0; v_sum_tax numeric := 0;
begin
  s := app.settings(me.org_id);
  v_today := app.today(me.org_id);
  if v_name = '' then perform app.fail('Customer name is required.'); end if;
  if v_days not between 1 and 365 then perform app.fail('Validity must be between 1 and 365 days.'); end if;
  if jsonb_array_length(coalesce(p->'lines', '[]')) = 0 then perform app.fail('Add at least one service.'); end if;
  if jsonb_array_length(p->'lines') > 50 then perform app.fail('A quotation can have up to 50 lines.'); end if;

  if p_id is null then
    if nullif(p->>'lead_id', '') is not null then l := app.lead_for(me, (p->>'lead_id')::uuid); end if;
    -- Only a sales member can turn a quotation into a sale, so an Admin prepares it for one.
    v_owner := case when me.role = 'sales' then me.id when l.id is not null then l.owner_id
      else (app.sales_member(me.org_id, nullif(p->>'owner_id', '')::uuid)).id end;
    v_code := 'QT-' || extract(year from v_today) || '-' || lpad(app.next_number(me.org_id, 'quote-' || extract(year from v_today))::text, 4, '0');
    insert into public.quotes (org_id, code, owner_id, lead_id, customer_name, issued_on, valid_until)
    values (me.org_id, v_code, v_owner, l.id, v_name, v_today, v_today + v_days) returning id into v_id;
  else
    q := app.quote_for(me, p_id);
    if q.status <> 'Draft' then perform app.fail('Only a draft can be edited.'); end if;
    v_id := q.id; v_code := q.code;
    select array_agg(x) into v_old from public.quote_lines x where x.quote_id = v_id;
    delete from public.quote_lines where quote_id = v_id;
  end if;

  for ln in select value from jsonb_array_elements(p->'lines') loop
    i := i + 1;
    select * into sv from public.services where id = (ln->>'service_id')::uuid and org_id = me.org_id;
    if sv.id is null then perform app.fail('Choose a valid service on line ' || i || '.'); end if;
    o := null;
    select x.* into o from unnest(v_old) x where x.service_id = sv.id limit 1;
    if o.id is null and not sv.active then perform app.fail(sv.name || ' is no longer offered.'); end if;
    -- A draft keeps the price it was first quoted at.
    v_price := coalesce(o.unit_price, sv.price); v_rate := coalesce(o.tax_rate, sv.tax_rate);
    v_qty := (ln->>'qty')::int; v_disc := round(coalesce((ln->>'discount')::numeric, 0), s.money_decimals);
    perform app.check_line(v_price, v_qty, v_disc);
    v_tx := v_price * v_qty - v_disc; v_tax := round(v_tx * v_rate / 100, s.money_decimals);
    v_sum_tx := v_sum_tx + v_tx; v_sum_tax := v_sum_tax + v_tax;
    insert into public.quote_lines (org_id, quote_id, position, service_id, service_code, service_name, unit_price, tax_rate, qty, discount, taxable, tax_total)
    values (me.org_id, v_id, i, sv.id, coalesce(o.service_code, sv.code), coalesce(o.service_name, sv.name), v_price, v_rate, v_qty, v_disc, v_tx, v_tax);
  end loop;

  update public.quotes set customer_name = v_name, phone = btrim(coalesce(p->>'phone', '')), email = btrim(coalesce(p->>'email', '')),
    notes = btrim(coalesce(p->>'notes', '')), valid_until = v_today + v_days, taxable = v_sum_tx, tax_total = v_sum_tax,
    tax_lines = app.split_tax(v_sum_tax, null, s.tax_label, s.tax_components, s.money_decimals), grand_total = v_sum_tx + v_sum_tax where id = v_id;
  perform app.audit(me, case when p_id is null then 'Quotation creation' else 'Quotation edited' end, v_code,
    case when p_id is null then '' else app.money(q.grand_total, me.org_id) end, app.money(v_sum_tx + v_sum_tax, me.org_id));
  return v_id;
end $$;

create function public.set_quote_status(p_id uuid, p_status text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me public.profiles := app.me('admin', 'sales'); q public.quotes; l public.leads; v jsonb := '{"won":false}';
begin
  q := app.quote_for(me, p_id);
  if not ((q.status = 'Draft' and p_status = 'Sent') or (q.status = 'Sent' and p_status in ('Accepted', 'Rejected'))) then
    perform app.fail('A ' || lower(q.status) || ' quotation cannot be marked ' || lower(p_status) || '.');
  end if;
  update public.quotes set status = p_status where id = q.id;
  perform app.audit(me, 'Quotation status', q.code, q.status, p_status);
  if q.lead_id is not null then
    select * into l from public.leads where id = q.lead_id for update;
    if p_status = 'Sent' and l.stage in ('New Lead', 'Contacted', 'Qualified') then v := app.move_lead(me, l, 'Proposal Sent');
    elsif p_status = 'Rejected' and l.stage not in ('Won', 'Lost') then v := app.move_lead(me, l, 'Lost');
    elsif p_status = 'Accepted' then v := app.move_lead(me, l, 'Won'); end if;
  end if;
  return v || jsonb_build_object('mine', q.owner_id = me.id);
end $$;

create function public.delete_quote(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me public.profiles := app.me('admin', 'sales'); q public.quotes;
begin
  q := app.quote_for(me, p_id);
  if q.status <> 'Draft' then perform app.fail('Only a draft can be deleted.'); end if;
  delete from public.quotes where id = q.id;
  perform app.audit(me, 'Quotation deleted', q.code, q.customer_name, '');
end $$;

-- ---------------------------------------------------------------- files

-- Attaches a file the caller has already uploaded into their own folder.
create function app.attach_file(me public.profiles, p_sale uuid, p_expense uuid, p_origin text, p_label text, p_path text, p_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_meta jsonb;
begin
  select metadata into v_meta from storage.objects
  where bucket_id = 'documents' and name = p_path and owner_id = me.id::text
    and (storage.foldername(name))[1] = me.org_id::text and (storage.foldername(name))[2] = me.id::text;
  if v_meta is null or app.path_attached(p_path) then perform app.fail('A file did not finish uploading. Please choose it again.'); end if;
  insert into public.documents (org_id, sale_id, expense_id, origin, label, file_name, path, mime, size_bytes, uploaded_by, uploaded_name)
  values (me.org_id, p_sale, p_expense, p_origin, coalesce(p_label, ''), left(coalesce(nullif(btrim(p_name), ''), 'document'), 200), p_path,
    v_meta->>'mimetype', coalesce((v_meta->>'size')::bigint, 0), me.id, me.full_name);
end $$;

-- ---------------------------------------------------------------- sales

create function public.create_sale(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me public.profiles := app.me('sales'); s public.org_settings; v_req uuid := (p->>'request_id')::uuid; r public.sales; sv public.services;
  ql public.quote_lines; q public.quotes; l public.leads; c public.customers; v_today date; v_price numeric; v_rate numeric;
  v_qty int := (p->>'qty')::int; v_disc numeric; v_tx numeric; v_tax numeric; v_total numeric; v_paid numeric; v_method text; v_account text;
  v_name text := btrim(coalesce(p->>'customer_name', '')); v_phone text; v_label text; d jsonb; v_job uuid; v_stage uuid; v_n text; i int := 0;
begin
  s := app.settings(me.org_id);
  if v_req is null then perform app.fail('Please reload the page and try again.'); end if;
  -- A double click or a retried request returns the first sale instead of making a second.
  perform pg_advisory_xact_lock(hashtextextended(v_req::text, 0));
  select * into r from public.sales where org_id = me.org_id and request_id = v_req;
  if r.id is not null then
    if r.owner_id <> me.id then perform app.deny(); end if;
    return jsonb_build_object('id', r.id, 'code', r.code);
  end if;
  if v_name = '' then perform app.fail('Customer name is required.'); end if;

  if nullif(p->>'quote_line_id', '') is not null then
    select * into ql from public.quote_lines where id = (p->>'quote_line_id')::uuid and org_id = me.org_id;
    if ql.id is null then perform app.deny('This quotation is not available to you.'); end if;
    q := app.quote_for(me, ql.quote_id);
    select * into ql from public.quote_lines where id = ql.id for update;
    if q.status <> 'Accepted' then perform app.fail('The customer needs to accept the quotation first.'); end if;
    if ql.sale_id is not null then perform app.fail('A sale already exists for this quotation line.'); end if;
    select * into sv from public.services where id = ql.service_id;
    v_price := ql.unit_price; v_rate := ql.tax_rate;
    if q.lead_id is not null then select * into l from public.leads where id = q.lead_id; end if;
  else
    select * into sv from public.services where id = nullif(p->>'service_id', '')::uuid and org_id = me.org_id and active;
    if sv.id is null then perform app.fail('Choose an active service.'); end if;
    v_price := sv.price; v_rate := sv.tax_rate;
    if nullif(p->>'lead_id', '') is not null then
      l := app.lead_for(me, (p->>'lead_id')::uuid);
      if l.stage <> 'Won' then perform app.fail('Mark the lead as Won before creating its sale.'); end if;
    end if;
  end if;

  v_disc := round(coalesce((p->>'discount')::numeric, 0), s.money_decimals);
  perform app.check_line(v_price, v_qty, v_disc);
  v_tx := v_price * v_qty - v_disc;
  v_tax := round(v_tx * v_rate / 100, s.money_decimals);
  v_total := v_tx + v_tax;
  v_paid := round(coalesce((p->>'amount_paid')::numeric, 0), s.money_decimals);
  if v_paid < 0 or v_paid > v_total then perform app.fail('Amount paid must be between zero and the grand total.'); end if;
  v_method := app.check_lookup(me.org_id, 'payment_method', p->>'payment_method', 'payment method');
  v_account := app.check_account(me.org_id, p->>'payment_account');

  foreach v_label in array s.sale_documents loop
    if not exists (select 1 from jsonb_array_elements(coalesce(p->'documents', '[]')) x where x->>'label' = v_label) then
      perform app.fail(v_label || ' is required.');
    end if;
  end loop;

  -- Join an existing customer only when the seller can already see that record.
  v_phone := app.norm_phone(p->>'customer_phone');
  select * into c from public.customers x where x.org_id = me.org_id
    and (x.owner_id = me.id or exists (select 1 from public.sales y where y.customer_id = x.id and y.owner_id = me.id))
    and ((l.id is not null and x.lead_id = l.id)
      or (v_phone is not null and app.norm_phone(x.phone) = v_phone)
      or (lower(x.name) = lower(v_name) and (v_phone is null or app.norm_phone(x.phone) is null)))
    order by (l.id is not null and x.lead_id = l.id) desc nulls last, x.created_at limit 1;
  if c.id is null then
    insert into public.customers (org_id, code, name, phone, email, owner_id, lead_id)
    values (me.org_id, 'CU-' || app.next_number(me.org_id, 'customer', 1001), v_name, btrim(coalesce(p->>'customer_phone', '')),
      btrim(coalesce(p->>'customer_email', '')), me.id, l.id) returning * into c;
    perform app.audit(me, 'Customer creation', c.code, '', v_name);
  else
    update public.customers set phone = case when phone = '' then btrim(coalesce(p->>'customer_phone', '')) else phone end,
      email = case when email = '' then btrim(coalesce(p->>'customer_email', '')) else email end where id = c.id;
  end if;

  v_today := app.today(me.org_id);
  insert into public.sales (org_id, code, request_id, sold_on, owner_id, customer_id, customer_name, customer_phone, customer_email,
    service_id, service_code, service_name, category, unit_price, tax_rate, qty, discount, taxable, tax_total, tax_lines, grand_total, amount_paid,
    payment_method, payment_account, notes, lead_id, quote_id)
  values (me.org_id, s.record_prefix || '-' || extract(year from v_today) || '-' || lpad(app.next_number(me.org_id, 'sale-' || extract(year from v_today))::text, 5, '0'),
    v_req, v_today, me.id, c.id, v_name, btrim(coalesce(p->>'customer_phone', '')), btrim(coalesce(p->>'customer_email', '')),
    sv.id, coalesce(ql.service_code, sv.code), coalesce(ql.service_name, sv.name), sv.category, v_price, v_rate, v_qty, v_disc, v_tx, v_tax,
    app.split_tax(v_tax, v_rate, s.tax_label, s.tax_components, s.money_decimals), v_total, v_paid,
    v_method, v_account, btrim(coalesce(p->>'notes', '')), l.id, q.id) returning * into r;

  if v_paid > 0 then
    insert into public.payments (org_id, sale_id, request_id, amount, method, account, recorded_by, recorded_name, paid_on)
    values (me.org_id, r.id, v_req, v_paid, v_method, v_account, me.id, me.full_name, v_today);
  end if;

  select id into v_stage from public.job_stages where org_id = me.org_id and kind = 'new';
  insert into public.jobs (org_id, code, sale_id, sale_code, sold_at, service_code, service_name, sales_owner_id, stage_id)
  values (me.org_id, 'JOB-' || r.code, r.id, r.code, r.sold_at, r.service_code, r.service_name, me.id, v_stage) returning id into v_job;
  foreach v_n in array s.job_checklist loop
    i := i + 1;
    insert into public.job_checklist (org_id, job_id, position, label) values (me.org_id, v_job, i, v_n);
  end loop;
  insert into public.job_events (org_id, job_id, event, actor_name) values (me.org_id, v_job, 'Created from sale', me.full_name);

  for d in select value from jsonb_array_elements(coalesce(p->'documents', '[]')) loop
    if d->>'label' = any (s.sale_documents) then
      perform app.attach_file(me, r.id, null, 'sale', d->>'label', d->>'path', d->>'file_name');
    end if;
  end loop;

  if ql.id is not null then
    update public.quote_lines set sale_id = r.id where id = ql.id;
    if not exists (select 1 from public.quote_lines where quote_id = q.id and sale_id is null) then
      update public.quotes set status = 'Converted' where id = q.id;
      perform app.audit(me, 'Quotation status', q.code, 'Accepted', 'Converted');
    end if;
  end if;
  perform app.audit(me, 'Sale creation', r.code, case when q.id is not null then 'From ' || q.code when l.id is not null then 'From ' || l.code else '' end, app.money(v_total, me.org_id));
  return jsonb_build_object('id', r.id, 'code', r.code);
end $$;

create function public.record_payment(p_sale uuid, p_request uuid, p_amount numeric, p_method text, p_account text) returns void
language plpgsql security definer set search_path = '' as $$
declare me public.profiles := app.me('admin', 'sales'); r public.sales; s public.org_settings; v numeric;
begin
  s := app.settings(me.org_id);
  select * into r from public.sales where id = p_sale and org_id = me.org_id for update;
  if r.id is null or (me.role <> 'admin' and r.owner_id <> me.id) then perform app.deny('This sale is not available to you.'); end if;
  if exists (select 1 from public.payments where org_id = me.org_id and request_id = p_request) then return; end if;
  v := round(p_amount, s.money_decimals);
  if v is null or v <= 0 then perform app.fail('Enter an amount above zero.'); end if;
  if v > r.amount_pending then perform app.fail('That is more than the ' || app.money(r.amount_pending, me.org_id) || ' still pending.'); end if;
  insert into public.payments (org_id, sale_id, request_id, amount, method, account, recorded_by, recorded_name, paid_on)
  values (me.org_id, r.id, p_request, v, app.check_lookup(me.org_id, 'payment_method', p_method, 'payment method'),
    app.check_account(me.org_id, p_account), me.id, me.full_name, app.today(me.org_id));
  update public.sales set amount_paid = amount_paid + v where id = r.id;
  perform app.audit(me, 'Payment received', r.code, app.money(r.amount_pending, me.org_id) || ' pending', app.money(v, me.org_id));
end $$;

-- ---------------------------------------------------------------- operations

create function app.job_event(me public.profiles, p_job uuid, p_event text) returns void
language sql security definer set search_path = '' as $$
  insert into public.job_events (org_id, job_id, event, actor_name) values (me.org_id, p_job, p_event, me.full_name)
$$;

-- The assigned operations member, and nobody else, works a job.
create function app.my_job(me public.profiles, p_id uuid) returns public.jobs
language plpgsql security definer set search_path = '' as $$
declare v public.jobs;
begin
  select * into v from public.jobs where id = p_id and org_id = me.org_id for update;
  if v.id is null or v.assigned_to is distinct from me.id then perform app.deny('This job is not assigned to you.'); end if;
  return v;
end $$;

create function app.set_job_stage(me public.profiles, j public.jobs, p_stage public.job_stages, p_progress int, p_event text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_old text;
begin
  select name into v_old from public.job_stages where id = j.stage_id;
  update public.jobs set stage_id = p_stage.id, progress = case when p_stage.kind = 'completed' then 100 else coalesce(p_progress, progress) end,
    updated_at = now() where id = j.id;
  perform app.job_event(me, j.id, p_event);
  if v_old <> p_stage.name then perform app.audit(me, 'Status change', j.code, v_old, p_stage.name); end if;
end $$;

create function app.stage_of(p_org uuid, p_kind public.stage_kind) returns public.job_stages
language sql stable security definer set search_path = '' as $$
  select * from public.job_stages where org_id = p_org and kind = p_kind
$$;

create function public.assign_job(p_id uuid, p_member uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me public.profiles := app.me('admin'); j public.jobs; m public.profiles; v_old text; st public.job_stages; v_days int;
begin
  select * into j from public.jobs where id = p_id and org_id = me.org_id for update;
  if j.id is null then perform app.fail('That job no longer exists.'); end if;
  select * into m from public.profiles where id = p_member and org_id = me.org_id and role = 'operations' and active;
  if m.id is null then perform app.fail('Choose an active operations member.'); end if;
  if j.assigned_to = m.id then return; end if;
  v_old := coalesce((select full_name from public.profiles where id = j.assigned_to), 'Unassigned');
  select s.expected_days into v_days from public.sales x join public.services s on s.id = x.service_id where x.id = j.sale_id;
  update public.jobs set assigned_to = m.id, started_on = coalesce(started_on, app.today(me.org_id)),
    due_on = coalesce(due_on, app.today(me.org_id) + coalesce(v_days, 5)), updated_at = now() where id = j.id;
  select * into st from public.job_stages where id = j.stage_id;
  if st.kind = 'new' then update public.jobs set stage_id = (app.stage_of(me.org_id, 'assigned')).id where id = j.id; end if;
  perform app.job_event(me, j.id, case when j.assigned_to is null then 'Assigned to ' || m.full_name else 'Reassigned from ' || v_old || ' to ' || m.full_name end);
  perform app.audit(me, 'Operation assignment', j.code, v_old, m.full_name);
end $$;

create function app.add_remark(me public.profiles, p_job uuid, p_body text) returns void
language sql security definer set search_path = '' as $$
  insert into public.job_remarks (org_id, job_id, body, author_id, author_name) values (me.org_id, p_job, btrim(p_body), me.id, me.full_name)
$$;

create function public.update_job(p_id uuid, p_stage uuid, p_progress int, p_remark text, p_documents jsonb default '[]') returns void
language plpgsql security definer set search_path = '' as $$
declare me public.profiles := app.me('operations'); j public.jobs; st public.job_stages; v_old text; d jsonb;
begin
  j := app.my_job(me, p_id);
  select * into st from public.job_stages where id = p_stage and org_id = me.org_id and (not archived or id = j.stage_id);
  if st.id is null or st.kind in ('new', 'submitted') then perform app.fail('Choose a valid status.'); end if;
  if p_progress is null or p_progress not between 0 and 100 then perform app.fail('Progress must be between 0 and 100.'); end if;
  select name into v_old from public.job_stages where id = j.stage_id;
  if coalesce(btrim(p_remark), '') <> '' then perform app.add_remark(me, j.id, p_remark); end if;
  for d in select value from jsonb_array_elements(coalesce(p_documents, '[]')) loop
    perform app.attach_file(me, j.sale_id, null, 'operations', '', d->>'path', d->>'file_name');
    perform app.job_event(me, j.id, 'Document uploaded: ' || left(coalesce(d->>'file_name', ''), 200));
  end loop;
  perform app.set_job_stage(me, j, st, p_progress, 'Status: ' || v_old || ' to ' || st.name || ', progress ' ||
    case when st.kind = 'completed' then 100 else p_progress end || '%');
end $$;

create function public.request_correction(p_id uuid, p_remark text) returns void
language plpgsql security definer set search_path = '' as $$
declare me public.profiles := app.me('operations'); j public.jobs; v text := coalesce(nullif(btrim(p_remark), ''), 'Correction required. Please review and resubmit.');
begin
  j := app.my_job(me, p_id);
  perform app.add_remark(me, j.id, v);
  perform app.set_job_stage(me, j, app.stage_of(me.org_id, 'correction'), null, left('Correction requested: ' || v, 1000));
end $$;

create function public.complete_job(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me public.profiles := app.me('operations');
begin
  perform app.set_job_stage(me, app.my_job(me, p_id), app.stage_of(me.org_id, 'completed'), 100, 'Marked completed');
end $$;

create function public.set_checklist_status(p_item uuid, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
declare me public.profiles := app.me('operations'); c public.job_checklist; j public.jobs;
begin
  select * into c from public.job_checklist where id = p_item and org_id = me.org_id;
  if c.id is null then perform app.deny('This job is not assigned to you.'); end if;
  j := app.my_job(me, c.job_id);
  if p_status not in ('Missing', 'Received', 'Verified', 'Rejected') then perform app.fail('Unknown checklist status.'); end if;
  if c.status = p_status then return; end if;
  update public.job_checklist set status = p_status where id = c.id;
  update public.jobs set updated_at = now() where id = j.id;
  perform app.job_event(me, j.id, 'Checklist: ' || c.label || ' marked ' || lower(p_status));
end $$;

create function public.submit_correction(p_id uuid, p_documents jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare me public.profiles := app.me('sales'); j public.jobs; d jsonb;
begin
  select * into j from public.jobs where id = p_id and org_id = me.org_id for update;
  if j.id is null or j.sales_owner_id <> me.id then perform app.deny('This job is not available to you.'); end if;
  if j.stage_id <> (app.stage_of(me.org_id, 'correction')).id then perform app.fail('This job is not waiting for a correction.'); end if;
  if jsonb_array_length(coalesce(p_documents, '[]')) = 0 then perform app.fail('Choose the replacement document first.'); end if;
  for d in select value from jsonb_array_elements(p_documents) loop
    perform app.attach_file(me, j.sale_id, null, 'correction', coalesce(d->>'label', ''), d->>'path', d->>'file_name');
  end loop;
  perform app.set_job_stage(me, j, app.stage_of(me.org_id, 'review'), null, 'Sales member uploaded a replacement document');
end $$;

-- ---------------------------------------------------------------- expenses

create function public.save_expense(p_id uuid, p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare me public.profiles := app.me('admin'); s public.org_settings; e public.expenses; v_amount numeric; v_rate numeric := coalesce((p->>'tax_rate')::numeric, 0);
  v_tax numeric; v_on date; v_id uuid; v_code text; v_cat text; v_method text;
begin
  s := app.settings(me.org_id);
  v_amount := round((p->>'amount')::numeric, s.money_decimals);
  if v_amount is null or v_amount <= 0 then perform app.fail('Enter an amount above zero.'); end if;
  if coalesce(btrim(p->>'vendor'), '') = '' then perform app.fail('Vendor is required.'); end if;
  v_on := coalesce(nullif(p->>'spent_on', '')::date, app.today(me.org_id));
  if v_on > app.today(me.org_id) then perform app.fail('The expense date cannot be in the future.'); end if;
  v_tax := round(v_amount * v_rate / 100, s.money_decimals);
  if p_id is not null then
    select * into e from public.expenses where id = p_id and org_id = me.org_id for update;
    if e.id is null then perform app.fail('That expense no longer exists.'); end if;
    if e.status <> 'Pending' then perform app.fail('An approved expense cannot be edited.'); end if;
  end if;
  v_cat := case when p->>'category' = e.category then e.category else app.check_lookup(me.org_id, 'expense_category', p->>'category', 'category') end;
  v_method := case when p->>'payment_method' = e.payment_method then e.payment_method else app.check_lookup(me.org_id, 'payment_method', p->>'payment_method', 'payment method') end;
  if p_id is null then
    v_code := 'EXP-' || extract(year from v_on) || '-' || app.next_number(me.org_id, 'expense-' || extract(year from v_on), 1000);
    insert into public.expenses (org_id, code, spent_on, category, vendor, amount, tax_rate, tax_total, total, payment_method, created_by, created_name)
    values (me.org_id, v_code, v_on, v_cat, btrim(p->>'vendor'), v_amount, v_rate, v_tax, v_amount + v_tax, v_method, me.id, me.full_name) returning id into v_id;
  else
    v_id := e.id; v_code := e.code;
  end if;
  update public.expenses set spent_on = v_on, category = v_cat, vendor = btrim(p->>'vendor'), description = btrim(coalesce(p->>'description', '')),
    amount = v_amount, tax_rate = v_rate, tax_total = v_tax, total = v_amount + v_tax, payment_method = v_method,
    payment_account = case when coalesce(p->>'payment_account', '') = coalesce(e.payment_account, '-') then e.payment_account else app.check_account(me.org_id, p->>'payment_account') end
  where id = v_id;
  if p->'receipt' is not null and jsonb_typeof(p->'receipt') = 'object' then
    perform app.attach_file(me, null, v_id, 'receipt', 'Receipt', p->'receipt'->>'path', p->'receipt'->>'file_name');
  end if;
  perform app.audit(me, case when p_id is null then 'Expense creation' else 'Expense edited' end, v_code,
    case when p_id is null then '' else app.money(e.total, me.org_id) end, app.money(v_amount + v_tax, me.org_id));
end $$;

create function public.approve_expense(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me public.profiles := app.me('admin'); v_code text;
begin
  update public.expenses set status = 'Approved', approved_by = me.full_name, approved_at = now()
  where id = p_id and org_id = me.org_id and status = 'Pending' returning code into v_code;
  if v_code is null then perform app.fail('That expense is already approved or no longer exists.'); end if;
  perform app.audit(me, 'Expense approval', v_code, 'Pending', 'Approved');
end $$;

create function public.delete_expense(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me public.profiles := app.me('admin'); e public.expenses;
begin
  select * into e from public.expenses where id = p_id and org_id = me.org_id for update;
  if e.id is null then perform app.fail('That expense no longer exists.'); end if;
  if e.status <> 'Pending' then perform app.fail('An approved expense cannot be deleted.'); end if;
  if exists (select 1 from public.documents where expense_id = e.id) then
    perform app.fail('This expense has a receipt attached, so it is kept as a record. Edit it instead.');
  end if;
  delete from public.expenses where id = e.id;
  perform app.audit(me, 'Expense deleted', e.code, app.money(e.total, me.org_id), '');
end $$;

-- ---------------------------------------------------------------- download log and AI limit

-- Verifies that the caller may open the record, then notes the download.
create function public.log_download(p_kind text, p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me public.profiles := app.me('admin', 'sales', 'operations'); v_ref text;
begin
  if p_kind = 'invoice' then
    select code into v_ref from public.sales where id = p_id and org_id = me.org_id and (me.role = 'admin' or owner_id = me.id);
  elsif p_kind = 'quotation' then
    select code into v_ref from public.quotes where id = p_id and org_id = me.org_id and (me.role = 'admin' or owner_id = me.id);
  elsif p_kind = 'document' then
    select d.file_name || ' (' || coalesce(j.sale_code, e.code) || ')' into v_ref from public.documents d
      left join public.jobs j on j.sale_id = d.sale_id left join public.expenses e on e.id = d.expense_id
      where d.id = p_id and d.org_id = me.org_id
        and (me.role = 'admin' or (d.sale_id is not null and me.id in (j.assigned_to, j.sales_owner_id)));
  end if;
  if v_ref is null then perform app.deny('This record is not available to you.'); end if;
  perform app.audit(me, 'Document download', v_ref, '', me.full_name);
end $$;

create function public.ai_take_turn() returns boolean
language plpgsql security definer set search_path = '' as $$
declare me public.profiles := app.me('admin', 'sales');
begin
  perform pg_advisory_xact_lock(hashtextextended('ai' || me.id::text, 0));
  delete from app.ai_requests where user_id = me.id and created_at < now() - interval '1 day';
  if (select count(*) from app.ai_requests where user_id = me.id and created_at > now() - interval '1 minute') >= 8
    or (select count(*) from app.ai_requests where user_id = me.id) >= 200 then return false; end if;
  insert into app.ai_requests (user_id) values (me.id);
  return true;
end $$;
