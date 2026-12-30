-- Importar a fatura do cartão (#142): estornos, cashback e outros créditos
-- passam a caber nas compras, com valor negativo, e abatem a fatura.

alter table public.card_purchases
  add column kind text not null default 'compra'
    check (kind in ('compra', 'estorno', 'cashback', 'credito')),
  drop constraint card_purchases_amount_check,
  drop constraint card_purchases_min_installment,
  add constraint card_purchases_amount_check check (
    case when kind = 'compra' then amount * 100 >= installments
      else amount < 0 and installments = 1 end
  );

comment on column public.card_purchases.amount is
  'Valor total da compra, somando as parcelas. Negativo nos créditos (kind diferente de compra).';

-- Guarda as compras lidas da fatura de uma vez: ou entram todas, ou nenhuma.
-- p_replace são parcelas que a pessoa tinha registrado avulsas ("Tênis 3/4")
-- e que a compra parcelada passa a cobrir.
create function public.import_card_purchases(
  p_card_id uuid, p_purchases jsonb, p_replace uuid[] default '{}'
)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_count integer;
begin
  delete from public.card_purchases where card_id = p_card_id and id = any (p_replace);
  insert into public.card_purchases
    (card_id, kind, description, category, amount, installments, purchased_on, first_invoice)
  select p_card_id, x.kind, x.description, x.category, x.amount, x.installments, x.purchased_on,
         x.first_invoice
    from jsonb_to_recordset(p_purchases) as x (
      kind text, description text, category text, amount numeric, installments smallint,
      purchased_on date, first_invoice date
    );
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;
revoke execute on function public.import_card_purchases from public, anon;
grant execute on function public.import_card_purchases to authenticated;
