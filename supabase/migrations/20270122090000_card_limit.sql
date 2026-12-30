-- Painel do cartão (#145): limite e cashback acumulado, os dois opcionais.

alter table public.credit_cards
  add column credit_limit numeric(12, 2) check (credit_limit > 0),
  add column cashback_balance numeric(12, 2) not null default 0 check (cashback_balance >= 0);

comment on column public.credit_cards.credit_limit is
  'Limite total do cartão, se a pessoa quiser acompanhar.';

comment on column public.credit_cards.cashback_balance is
  'Cashback acumulado e ainda não resgatado. Não abate a fatura nem entra em nenhum saldo.';

-- As funções ganham o limite e o cashback no fim. Trocar os parâmetros pede criar de novo.
drop function public.create_credit_card(text, integer, integer, date, integer);
drop function public.update_credit_card(uuid, text, integer, integer, date);

create function public.create_credit_card(
  p_name text,
  p_closing_day integer,
  p_due_day integer,
  p_first_due date,
  p_remind_days integer default 1,
  p_credit_limit numeric default null,
  p_cashback_balance numeric default 0
)
returns public.credit_cards
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_card public.credit_cards;
begin
  insert into public.credit_cards (name, closing_day, credit_limit, cashback_balance)
  values (btrim(p_name), p_closing_day, p_credit_limit, p_cashback_balance)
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
  p_next_due date,
  p_credit_limit numeric default null,
  p_cashback_balance numeric default 0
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
     set name = btrim(p_name), closing_day = p_closing_day, credit_limit = p_credit_limit,
         cashback_balance = p_cashback_balance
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

revoke execute on function public.create_credit_card, public.update_credit_card from public, anon;
grant execute on function public.create_credit_card, public.update_credit_card to authenticated;
