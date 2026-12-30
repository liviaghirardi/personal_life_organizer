-- Parcelamento fora do cartão (carnê, boleto, financiamento): uma conta fixa
-- que termina na última parcela.
--
-- As parcelas do cartão não passam por aqui: já estão em card_purchases e são
-- pagas pela fatura.

alter table public.recurring_bills
  add column installments smallint,
  -- Mês da última parcela, no dia 1. O número de cada parcela sai da distância
  -- até ele, então mudar o dia do vencimento não mexe na contagem.
  add column last_installment date,
  add constraint recurring_bills_installments_check check (installments between 2 and 480),
  add constraint recurring_bills_last_installment_check
    check (extract(day from last_installment) = 1),
  add constraint recurring_bills_installments_pair
    check ((installments is null) = (last_installment is null)),
  add constraint recurring_bills_installments_fixed
    check (installments is null or (due_day is not null and card_id is null));

comment on column public.recurring_bills.installments is
  'Total de parcelas; vazio na conta que não tem fim. O valor da conta é o de cada parcela.';
comment on column public.recurring_bills.last_installment is
  'Mês em que vence a última parcela, no dia 1.';

-- Um carnê pode repetir o nome de outro que já terminou e saiu da lista.
drop index public.recurring_bills_name_unique;
create unique index recurring_bills_name_unique
  on public.recurring_bills (user_id, lower(btrim(name)))
  where due_day is not null and card_id is null and installments is null;

grant update (installments, last_installment) on public.recurring_bills to authenticated;

-- ---------------------------------------------------------------------------
-- Regra de repetição: a da conta fixa, até o vencimento da última parcela.
-- ---------------------------------------------------------------------------
create function public.bill_rrule_until(p_due_day integer, p_last_installment date)
returns text
language sql
immutable
set search_path = ''
as $$
  select public.bill_rrule(p_due_day) || coalesce(
    ';UNTIL=' || to_char(p_last_installment, 'YYYYMM') || lpad(least(
      p_due_day,
      extract(day from (date_trunc('month', p_last_installment) + interval '1 month - 1 day'))::integer
    )::text, 2, '0'),
    ''
  );
$$;

-- ---------------------------------------------------------------------------
-- As funções ganham as parcelas. Sem elas, tudo continua como antes.
-- ---------------------------------------------------------------------------
drop function public.create_recurring_bill(text, numeric, integer, date, text, integer);
drop function public.update_recurring_bill(uuid, text, numeric, integer, text, date);

create function public.create_recurring_bill(
  p_name text,
  p_amount numeric,
  p_due_day integer,
  p_first_due date,
  p_category text default null,
  p_remind_days integer default 1,
  p_installments integer default null,
  p_last_installment date default null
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
  if p_last_installment < date_trunc('month', p_first_due) then
    raise exception 'A última parcela vem depois do primeiro vencimento' using errcode = '22023';
  end if;
  if p_remind_days is not null and p_remind_days not between 0 and 30 then
    raise exception 'Lembrete de 0 a 30 dias antes' using errcode = '22023';
  end if;

  insert into public.items (kind, area, title, date, rrule, reminder_minutes)
  values ('tarefa', 'financeiro', left(btrim(p_name), 200), p_first_due,
    public.bill_rrule_until(p_due_day, p_last_installment), p_remind_days * 1440)
  returning id into v_item_id;

  insert into public.recurring_bills
    (name, amount, category, due_day, item_id, installments, last_installment)
  values (btrim(p_name), p_amount, nullif(btrim(p_category), ''), p_due_day, v_item_id,
    p_installments, p_last_installment)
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
  p_next_due date default null,
  p_installments integer default null,
  p_last_installment date default null
)
returns public.recurring_bills
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_bill public.recurring_bills;
  v_start date;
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

  select date into v_start from public.items where id = v_bill.item_id;
  if p_due_day <> v_bill.due_day then
    if p_next_due is null or not public.is_bill_due_date(p_next_due, p_due_day) then
      raise exception 'O próximo vencimento precisa cair no novo dia' using errcode = '22023';
    end if;
    v_start := p_next_due;
  end if;
  if p_last_installment < date_trunc('month', v_start) then
    raise exception 'A última parcela vem depois do próximo vencimento' using errcode = '22023';
  end if;

  update public.items set title = left(btrim(p_name), 200) where id = v_bill.item_id;
  -- A repetição só é reescrita quando muda algo nela.
  if p_due_day <> v_bill.due_day or p_last_installment is distinct from v_bill.last_installment then
    update public.items
       set date = v_start, rrule = public.bill_rrule_until(p_due_day, p_last_installment)
     where id = v_bill.item_id;
  end if;

  update public.recurring_bills
     set name = btrim(p_name), amount = p_amount, category = nullif(btrim(p_category), ''),
         due_day = p_due_day, installments = p_installments, last_installment = p_last_installment
   where id = p_id
  returning * into v_bill;

  return v_bill;
end;
$$;

revoke execute on function public.create_recurring_bill, public.update_recurring_bill,
  public.bill_rrule_until from public, anon;
grant execute on function public.create_recurring_bill, public.update_recurring_bill,
  public.bill_rrule_until to authenticated;
