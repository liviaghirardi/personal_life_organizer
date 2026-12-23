-- Contas recorrentes (#44): contas fixas mensais que viram item na agenda.
--
-- Como os prazos da faculdade, a conta é um item da agenda (aparece no Hoje,
-- tem lembrete antes do vencimento); recurring_bills guarda o valor, a
-- categoria e o dia do vencimento.
--
-- Pagar uma conta é registrar uma saída ligada a ela e ao vencimento do mês
-- (transactions.bill_id + bill_due_on). Pagar e concluir são a mesma coisa:
--   - registrar o pagamento conclui a ocorrência na agenda;
--   - concluir a ocorrência na agenda registra o pagamento (valor da conta,
--     no dia do vencimento);
--   - desfazer um desfaz o outro.
-- Excluir a conta (ou o item) mantém os pagamentos como saídas comuns.

-- ---------------------------------------------------------------------------
-- recurring_bills
-- ---------------------------------------------------------------------------
create table public.recurring_bills (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 200),
  amount numeric(12, 2) not null check (amount > 0),
  category text check (char_length(btrim(category)) between 1 and 60),
  -- Dia do vencimento. 29 a 31 caem no último dia nos meses mais curtos.
  due_day smallint not null check (due_day between 1 and 31),
  item_id uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint recurring_bills_id_user_unique unique (id, user_id),
  constraint recurring_bills_item_unique unique (item_id),
  -- Excluir o item na agenda exclui a conta.
  constraint recurring_bills_item_fk foreign key (item_id, user_id)
    references public.items (id, user_id) on delete cascade
);

comment on table public.recurring_bills is 'Contas fixas mensais; cada uma é um item da agenda que se repete no dia do vencimento.';

create index recurring_bills_user_idx on public.recurring_bills (user_id);
create index recurring_bills_item_user_idx on public.recurring_bills (item_id, user_id);
create unique index recurring_bills_name_unique
  on public.recurring_bills (user_id, lower(btrim(name)));

create trigger recurring_bills_set_updated_at
  before update on public.recurring_bills
  for each row execute function public.set_updated_at();

-- Excluir a conta tira o item da agenda.
create function public.delete_bill_item()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  delete from public.items where id = old.item_id;
  return old;
end;
$$;

create trigger recurring_bills_delete_item
  after delete on public.recurring_bills
  for each row execute function public.delete_bill_item();

-- ---------------------------------------------------------------------------
-- Pagamentos: a saída ligada à conta e ao vencimento.
-- ---------------------------------------------------------------------------
alter table public.transactions
  add column bill_id uuid,
  add column bill_due_on date,
  -- Excluir a conta limpa bill_id; bill_due_on fica como histórico.
  add constraint transactions_bill_needs_due check (bill_id is null or bill_due_on is not null),
  add constraint transactions_bill_is_expense check (bill_id is null or kind = 'saida'),
  add constraint transactions_bill_due_unique unique (bill_id, bill_due_on),
  add constraint transactions_bill_fk foreign key (bill_id, user_id)
    references public.recurring_bills (id, user_id) on delete set null (bill_id);

comment on column public.transactions.bill_due_on is 'Vencimento (ocorrência na agenda) que este lançamento pagou.';

create index transactions_bill_user_idx on public.transactions (bill_id, user_id)
  where bill_id is not null;

-- A ligação com a conta não muda depois de criada: para corrigir, exclui-se
-- o pagamento e registra-se de novo.
revoke update on public.transactions from authenticated;
grant update (kind, amount, description, category, occurred_on, notes, goal_id)
  on public.transactions to authenticated;

-- Pagamento registrado → conclui a ocorrência na agenda.
create function public.complete_bill_occurrence()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  insert into public.item_completions (user_id, item_id, occurrence_date)
  select new.user_id, b.item_id, new.bill_due_on
    from public.recurring_bills b
   where b.id = new.bill_id
  on conflict (item_id, occurrence_date) do nothing;
  return null;
end;
$$;

create trigger transactions_complete_bill
  after insert on public.transactions
  for each row when (new.bill_id is not null)
  execute function public.complete_bill_occurrence();

-- Pagamento excluído → a ocorrência volta a ficar pendente.
create function public.reopen_bill_occurrence()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  delete from public.item_completions c
   using public.recurring_bills b
   where b.id = old.bill_id
     and c.item_id = b.item_id
     and c.occurrence_date = old.bill_due_on;
  return null;
end;
$$;

create trigger transactions_reopen_bill
  after delete on public.transactions
  for each row when (old.bill_id is not null)
  execute function public.reopen_bill_occurrence();

-- Ocorrência concluída na agenda → registra o pagamento com o valor da conta.
create function public.pay_bill_from_completion()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  insert into public.transactions
    (user_id, kind, amount, description, category, occurred_on, bill_id, bill_due_on)
  select new.user_id, 'saida', b.amount, b.name, b.category, new.occurrence_date, b.id, new.occurrence_date
    from public.recurring_bills b
   where b.item_id = new.item_id
  on conflict (bill_id, bill_due_on) do nothing;
  return null;
end;
$$;

create trigger item_completions_pay_bill
  after insert on public.item_completions
  for each row execute function public.pay_bill_from_completion();

-- Conclusão desfeita na agenda → exclui o pagamento daquele vencimento.
-- Se o próprio item foi excluído (a conta vai junto), os pagamentos ficam.
create function public.unpay_bill_from_completion()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from public.items where id = old.item_id) then
    return null;
  end if;
  delete from public.transactions t
   using public.recurring_bills b
   where b.item_id = old.item_id
     and t.bill_id = b.id
     and t.bill_due_on = old.occurrence_date;
  return null;
end;
$$;

create trigger item_completions_unpay_bill
  after delete on public.item_completions
  for each row execute function public.unpay_bill_from_completion();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.recurring_bills enable row level security;
revoke all on public.recurring_bills from anon;

create policy "Contas recorrentes: ler as próprias" on public.recurring_bills
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Contas recorrentes: criar as próprias" on public.recurring_bills
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Contas recorrentes: alterar as próprias" on public.recurring_bills
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Contas recorrentes: excluir as próprias" on public.recurring_bills
  for delete to authenticated using ((select auth.uid()) = user_id);

-- O app cria e altera pelas funções abaixo, que mantêm o item da agenda
-- junto. A ligação conta ↔ item não muda depois de criada.
revoke update on public.recurring_bills from authenticated;
grant update (name, amount, category, due_day) on public.recurring_bills to authenticated;

-- ---------------------------------------------------------------------------
-- Funções: criar e alterar a conta junto com o item da agenda.
-- security invoker: rodam como a pessoa, então o RLS vale.
-- ---------------------------------------------------------------------------

-- Regra de repetição do vencimento (a mesma que o app escreve em recurrence.ts).
create function public.bill_rrule(p_due_day integer)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_due_day <= 28 then 'FREQ=MONTHLY;BYMONTHDAY=' || p_due_day
    else 'FREQ=MONTHLY;BYMONTHDAY='
      || (select string_agg(d::text, ',' order by d) from generate_series(28, p_due_day) d)
      || ';BYSETPOS=-1'
  end;
$$;

-- O vencimento cai nesse dia? (dia N, ou o último dia se o mês for mais curto)
create function public.is_bill_due_date(p_date date, p_due_day integer)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select extract(day from p_date)::integer = least(
    p_due_day,
    extract(day from (date_trunc('month', p_date) + interval '1 month - 1 day'))::integer
  );
$$;

-- p_first_due: primeiro vencimento (o app calcula com o "hoje" da pessoa).
-- p_remind_days: lembrar quantos dias antes (0 = no dia), de 0 a 30.
create function public.create_recurring_bill(
  p_name text,
  p_amount numeric,
  p_due_day integer,
  p_first_due date,
  p_category text default null,
  p_remind_days integer default 1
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
    raise exception 'Dê um nome para a conta' using errcode = '22004';
  end if;
  if p_due_day is null or p_due_day not between 1 and 31 then
    raise exception 'Vencimento entre os dias 1 e 31' using errcode = '22023';
  end if;
  if p_first_due is null or not public.is_bill_due_date(p_first_due, p_due_day) then
    raise exception 'O primeiro vencimento precisa cair no dia da conta' using errcode = '22023';
  end if;
  if p_remind_days is not null and p_remind_days not between 0 and 30 then
    raise exception 'Lembrete de 0 a 30 dias antes' using errcode = '22023';
  end if;

  insert into public.items (kind, area, title, date, rrule, reminder_minutes)
  values ('tarefa', 'financeiro', left(btrim(p_name), 200), p_first_due,
    public.bill_rrule(p_due_day), p_remind_days * 1440)
  returning id into v_item_id;

  insert into public.recurring_bills (name, amount, category, due_day, item_id)
  values (btrim(p_name), p_amount, nullif(btrim(p_category), ''), p_due_day, v_item_id)
  returning * into v_bill;

  return v_bill;
end;
$$;

-- Mudar o dia do vencimento recomeça a repetição em p_next_due (obrigatório
-- nesse caso); os pagamentos já feitos continuam registrados.
create function public.update_recurring_bill(
  p_id uuid,
  p_name text,
  p_amount numeric,
  p_due_day integer,
  p_category text default null,
  p_next_due date default null
)
returns public.recurring_bills
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_bill public.recurring_bills;
begin
  select * into v_bill from public.recurring_bills where id = p_id;
  if not found then
    raise exception 'Conta não encontrada' using errcode = 'P0002';
  end if;
  if coalesce(btrim(p_name), '') = '' then
    raise exception 'Dê um nome para a conta' using errcode = '22004';
  end if;
  if p_due_day is null or p_due_day not between 1 and 31 then
    raise exception 'Vencimento entre os dias 1 e 31' using errcode = '22023';
  end if;

  if p_due_day <> v_bill.due_day then
    if p_next_due is null or not public.is_bill_due_date(p_next_due, p_due_day) then
      raise exception 'O próximo vencimento precisa cair no novo dia' using errcode = '22023';
    end if;
    update public.items
       set title = left(btrim(p_name), 200), date = p_next_due, rrule = public.bill_rrule(p_due_day)
     where id = v_bill.item_id;
  else
    update public.items set title = left(btrim(p_name), 200) where id = v_bill.item_id;
  end if;

  update public.recurring_bills
     set name = btrim(p_name), amount = p_amount, category = nullif(btrim(p_category), ''),
         due_day = p_due_day
   where id = p_id
  returning * into v_bill;

  return v_bill;
end;
$$;

revoke execute on function public.create_recurring_bill, public.update_recurring_bill,
  public.bill_rrule, public.is_bill_due_date from public, anon;
grant execute on function public.create_recurring_bill, public.update_recurring_bill,
  public.bill_rrule, public.is_bill_due_date to authenticated;
