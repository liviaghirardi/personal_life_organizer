-- Cartão de crédito: compras acompanhadas à parte, sem entrar nas saídas.
--
-- Cada cartão tem uma conta (recurring_bills.card_id) que é a fatura: vence
-- todo mês, está na agenda e é paga como qualquer conta. O valor da fatura não
-- fica guardado: é a soma das parcelas das compras naquele mês. Só o pagamento
-- vira lançamento.

-- ---------------------------------------------------------------------------
-- credit_cards
-- ---------------------------------------------------------------------------
create table public.credit_cards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 100),
  -- 29 a 31 caem no último dia nos meses mais curtos. O vencimento fica na conta.
  closing_day smallint not null check (closing_day between 1 and 31),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint credit_cards_id_user_unique unique (id, user_id)
);

comment on table public.credit_cards is 'Cartões de crédito. A fatura é a conta em recurring_bills com este card_id.';

create unique index credit_cards_name_unique
  on public.credit_cards (user_id, lower(btrim(name)));

create trigger credit_cards_set_updated_at
  before update on public.credit_cards
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- card_purchases
-- ---------------------------------------------------------------------------
create table public.card_purchases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  card_id uuid not null,
  description text not null check (char_length(btrim(description)) between 1 and 200),
  category text check (char_length(btrim(category)) between 1 and 60),
  -- Valor total da compra, somando as parcelas.
  amount numeric(12, 2) not null check (amount > 0),
  installments smallint not null default 1 check (installments between 1 and 60),
  purchased_on date not null default current_date,
  -- Mês de vencimento da primeira fatura, no dia 1. Fica guardado para que
  -- mudar o fechamento do cartão não mexa nas faturas antigas.
  first_invoice date not null check (extract(day from first_invoice) = 1),
  last_invoice date not null
    generated always as ((first_invoice + make_interval(months => installments - 1))::date) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  -- Toda parcela tem pelo menos 1 centavo.
  constraint card_purchases_min_installment check (amount * 100 >= installments),
  constraint card_purchases_card_fk foreign key (card_id, user_id)
    references public.credit_cards (id, user_id) on delete cascade
);

comment on table public.card_purchases is 'Compras no cartão, para acompanhar. Não são lançamentos: só o pagamento da fatura é.';

create index card_purchases_user_invoice_idx on public.card_purchases (user_id, last_invoice);
create index card_purchases_card_user_idx on public.card_purchases (card_id, user_id);

create trigger card_purchases_set_updated_at
  before update on public.card_purchases
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- recurring_bills: a fatura do cartão.
-- ---------------------------------------------------------------------------
alter table public.recurring_bills
  add column card_id uuid,
  add constraint recurring_bills_card_unique unique (card_id),
  add constraint recurring_bills_card_fk foreign key (card_id, user_id)
    references public.credit_cards (id, user_id) on delete cascade,
  drop constraint recurring_bills_amount_check,
  add constraint recurring_bills_amount_check check (
    case when card_id is null then amount > 0 else amount = 0 and due_day is not null end
  );

comment on column public.recurring_bills.card_id is 'Preenchido na conta que é a fatura de um cartão; o valor (0 aqui) vem das compras.';

create index recurring_bills_card_user_idx on public.recurring_bills (card_id, user_id)
  where card_id is not null;

-- A fatura pode ter o mesmo nome de uma conta fixa que já existia.
drop index public.recurring_bills_name_unique;
create unique index recurring_bills_name_unique
  on public.recurring_bills (user_id, lower(btrim(name)))
  where due_day is not null and card_id is null;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.credit_cards enable row level security;
alter table public.card_purchases enable row level security;
revoke all on public.credit_cards, public.card_purchases from anon;

create policy "Cartões: ler os próprios" on public.credit_cards
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Cartões: criar os próprios" on public.credit_cards
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Cartões: alterar os próprios" on public.credit_cards
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Cartões: excluir os próprios" on public.credit_cards
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy "Compras no cartão: ler as próprias" on public.card_purchases
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Compras no cartão: criar as próprias" on public.card_purchases
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Compras no cartão: alterar as próprias" on public.card_purchases
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Compras no cartão: excluir as próprias" on public.card_purchases
  for delete to authenticated using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- Valor da fatura: a soma das parcelas que caem no mês. Os centavos que
-- sobram da divisão ficam na primeira parcela (a mesma conta de finance.ts).
-- ---------------------------------------------------------------------------
create function public.card_invoice_total(p_card_id uuid, p_date date)
returns numeric
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(sum(
    trunc(p.amount / p.installments, 2)
    + case when p.first_invoice = date_trunc('month', p_date)::date
        then p.amount - trunc(p.amount / p.installments, 2) * p.installments
        else 0 end
  ), 0)
    from public.card_purchases p
   where p.card_id = p_card_id
     and date_trunc('month', p_date)::date between p.first_invoice and p.last_invoice;
$$;

-- Concluir a fatura na agenda registra o pagamento com o valor dela. Fatura
-- sem compras não gera lançamento.
create or replace function public.pay_bill_from_completion()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  insert into public.transactions
    (user_id, kind, amount, description, category, occurred_on, bill_id, bill_due_on)
  select new.user_id, 'saida', v.amount, b.name, b.category, new.occurrence_date, b.id, new.occurrence_date
    from public.recurring_bills b
   cross join lateral (
     select case when b.card_id is null then b.amount
       else public.card_invoice_total(b.card_id, new.occurrence_date) end as amount
   ) v
   where b.item_id = new.item_id
     and v.amount > 0
  on conflict (bill_id, bill_due_on) do nothing;
  return null;
end;
$$;

-- ---------------------------------------------------------------------------
-- Funções: criar e alterar o cartão junto com a fatura e o item da agenda.
-- ---------------------------------------------------------------------------
create function public.create_card_bill(
  p_card_id uuid, p_name text, p_due_day integer, p_first_due date, p_remind_days integer
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_item_id uuid;
begin
  if p_due_day is null or p_due_day not between 1 and 31 then
    raise exception 'Vencimento entre os dias 1 e 31' using errcode = '22023';
  end if;
  if p_first_due is null or not public.is_bill_due_date(p_first_due, p_due_day) then
    raise exception 'O próximo vencimento precisa cair no dia da fatura' using errcode = '22023';
  end if;
  if p_remind_days is not null and p_remind_days not between 0 and 30 then
    raise exception 'Lembrete de 0 a 30 dias antes' using errcode = '22023';
  end if;

  insert into public.items (kind, area, title, date, rrule, reminder_minutes)
  values ('tarefa', 'financeiro', 'Fatura ' || btrim(p_name), p_first_due,
    public.bill_rrule(p_due_day), p_remind_days * 1440)
  returning id into v_item_id;

  insert into public.recurring_bills (name, amount, category, due_day, item_id, card_id)
  values ('Fatura ' || btrim(p_name), 0, 'Cartão de crédito', p_due_day, v_item_id, p_card_id);
end;
$$;

create function public.create_credit_card(
  p_name text,
  p_closing_day integer,
  p_due_day integer,
  p_first_due date,
  p_remind_days integer default 1
)
returns public.credit_cards
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_card public.credit_cards;
begin
  insert into public.credit_cards (name, closing_day)
  values (btrim(p_name), p_closing_day)
  returning * into v_card;
  perform public.create_card_bill(v_card.id, p_name, p_due_day, p_first_due, p_remind_days);
  return v_card;
end;
$$;

-- p_next_due: usado quando o dia do vencimento muda, ou quando a fatura foi
-- excluída pela agenda e precisa voltar.
create function public.update_credit_card(
  p_id uuid,
  p_name text,
  p_closing_day integer,
  p_due_day integer,
  p_next_due date
)
returns public.credit_cards
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_card public.credit_cards;
  v_bill public.recurring_bills;
begin
  update public.credit_cards
     set name = btrim(p_name), closing_day = p_closing_day
   where id = p_id
  returning * into v_card;
  if not found then
    raise exception 'Cartão não encontrado' using errcode = 'P0002';
  end if;

  select * into v_bill from public.recurring_bills where card_id = p_id;
  if not found then
    perform public.create_card_bill(p_id, p_name, p_due_day, p_next_due, 1);
    return v_card;
  end if;

  if p_due_day is distinct from v_bill.due_day then
    if p_due_day is null or p_due_day not between 1 and 31
      or p_next_due is null or not public.is_bill_due_date(p_next_due, p_due_day) then
      raise exception 'O próximo vencimento precisa cair no novo dia' using errcode = '22023';
    end if;
    update public.items
       set date = p_next_due, rrule = public.bill_rrule(p_due_day)
     where id = v_bill.item_id;
  end if;
  update public.items set title = 'Fatura ' || btrim(p_name) where id = v_bill.item_id;
  update public.recurring_bills
     set name = 'Fatura ' || btrim(p_name), due_day = p_due_day
   where id = v_bill.id;

  return v_card;
end;
$$;

revoke execute on function public.card_invoice_total, public.create_card_bill,
  public.create_credit_card, public.update_credit_card from public, anon;
grant execute on function public.card_invoice_total, public.create_card_bill,
  public.create_credit_card, public.update_credit_card to authenticated;
