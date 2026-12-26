-- Contas a pagar: gastos variáveis e data prevista de pagamento.
--
-- Um gasto variável não aparece todo mês. É uma conta (recurring_bills) sem
-- due_day, ligada a um item da agenda sem repetição, na data do vencimento.
-- Pagar, desfazer e concluir na agenda funcionam como nas contas fixas.

-- ---------------------------------------------------------------------------
-- recurring_bills: due_day vazio = gasto variável.
-- ---------------------------------------------------------------------------
alter table public.recurring_bills alter column due_day drop not null;

comment on table public.recurring_bills is 'Contas a pagar. Com due_day: conta fixa, repete todo mês. Sem due_day: gasto variável, vence uma vez, na data do item da agenda.';

-- O nome só não se repete entre as contas fixas: "Presente" pode ter vários.
drop index public.recurring_bills_name_unique;
create unique index recurring_bills_name_unique
  on public.recurring_bills (user_id, lower(btrim(name)))
  where due_day is not null;

-- ---------------------------------------------------------------------------
-- bill_plans: quando a pessoa pretende pagar cada vencimento.
-- ---------------------------------------------------------------------------
create table public.bill_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  bill_id uuid not null,
  -- O vencimento a que a previsão se refere.
  due_on date not null,
  planned_on date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint bill_plans_due_unique unique (bill_id, due_on),
  constraint bill_plans_bill_fk foreign key (bill_id, user_id)
    references public.recurring_bills (id, user_id) on delete cascade
);

comment on table public.bill_plans is 'Data prevista para pagar um vencimento; não muda o vencimento nem a agenda.';

create index bill_plans_user_idx on public.bill_plans (user_id);
create index bill_plans_bill_user_idx on public.bill_plans (bill_id, user_id);

create trigger bill_plans_set_updated_at
  before update on public.bill_plans
  for each row execute function public.set_updated_at();

alter table public.bill_plans enable row level security;
revoke all on public.bill_plans from anon;

create policy "Previsões: ler as próprias" on public.bill_plans
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Previsões: criar as próprias" on public.bill_plans
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Previsões: alterar as próprias" on public.bill_plans
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Previsões: excluir as próprias" on public.bill_plans
  for delete to authenticated using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- Funções: criar e alterar o gasto variável junto com o item da agenda.
-- ---------------------------------------------------------------------------
create function public.create_one_off_bill(
  p_name text,
  p_amount numeric,
  p_due_on date,
  p_category text default null,
  p_remind_days integer default 1,
  p_planned_on date default null
)
returns public.recurring_bills
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_item_id uuid;
  v_bill public.recurring_bills;
begin
  if coalesce(btrim(p_name), '') = '' then
    raise exception 'Dê um nome para o gasto' using errcode = '22004';
  end if;
  if p_due_on is null then
    raise exception 'Escolha o vencimento' using errcode = '22004';
  end if;
  if p_remind_days is not null and p_remind_days not between 0 and 30 then
    raise exception 'Lembrete de 0 a 30 dias antes' using errcode = '22023';
  end if;

  insert into public.items (kind, area, title, date, reminder_minutes)
  values ('tarefa', 'financeiro', left(btrim(p_name), 200), p_due_on, p_remind_days * 1440)
  returning id into v_item_id;

  insert into public.recurring_bills (name, amount, category, due_day, item_id)
  values (btrim(p_name), p_amount, nullif(btrim(p_category), ''), null, v_item_id)
  returning * into v_bill;

  if p_planned_on is not null then
    insert into public.bill_plans (bill_id, due_on, planned_on)
    values (v_bill.id, p_due_on, p_planned_on);
  end if;

  return v_bill;
end;
$$;

-- A previsão acompanha o novo vencimento. Com o gasto já pago, o vencimento
-- não muda: o pagamento e a conclusão na agenda estão ligados a ele.
create function public.update_one_off_bill(
  p_id uuid,
  p_name text,
  p_amount numeric,
  p_due_on date,
  p_category text default null
)
returns public.recurring_bills
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_bill public.recurring_bills;
  v_due_on date;
begin
  select * into v_bill from public.recurring_bills where id = p_id and due_day is null;
  if not found then
    raise exception 'Gasto não encontrado' using errcode = 'P0002';
  end if;
  if coalesce(btrim(p_name), '') = '' then
    raise exception 'Dê um nome para o gasto' using errcode = '22004';
  end if;
  if p_due_on is null then
    raise exception 'Escolha o vencimento' using errcode = '22004';
  end if;

  select date into v_due_on from public.items where id = v_bill.item_id;
  if p_due_on is distinct from v_due_on then
    if exists (select 1 from public.transactions where bill_id = p_id) then
      raise exception 'Desfaça o pagamento para mudar o vencimento' using errcode = '22023';
    end if;
    update public.bill_plans set due_on = p_due_on where bill_id = p_id and due_on = v_due_on;
  end if;

  update public.items
     set title = left(btrim(p_name), 200), date = p_due_on
   where id = v_bill.item_id;

  update public.recurring_bills
     set name = btrim(p_name), amount = p_amount, category = nullif(btrim(p_category), '')
   where id = p_id
  returning * into v_bill;

  return v_bill;
end;
$$;

revoke execute on function public.create_one_off_bill, public.update_one_off_bill from public, anon;
grant execute on function public.create_one_off_bill, public.update_one_off_bill to authenticated;
