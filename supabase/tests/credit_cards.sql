-- Teste do cartão de crédito: compras, valor e pagamento da fatura, RLS.
-- Roda numa transação desfeita no final.
--   npm run db:test-rls
begin;

create temp table checks (name text, ok boolean) on commit drop;
grant all on checks to authenticated, anon;

insert into auth.users (id, email, aud, role)
values
  ('00000000-0000-4000-a000-00000000000a', 'teste-a@lune.invalid', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-a000-00000000000b', 'teste-b@lune.invalid', 'authenticated', 'authenticated');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000a","role":"authenticated"}', true);

create temp table ids (name text primary key, id uuid) on commit drop;
grant all on ids to authenticated;

select public.create_recurring_bill('Fatura Roxinho', 300, 10, '2027-02-10');
insert into ids select 'cartao', id from public.create_credit_card('Roxinho', 3, 10, '2027-02-10', 3);

insert into checks select 'Cartão cria a fatura na agenda, mesmo com conta de nome igual',
  (select b.name = 'Fatura Roxinho' and b.amount = 0 and i.date = '2027-02-10'
      and i.rrule = 'FREQ=MONTHLY;BYMONTHDAY=10' and i.reminder_minutes = 3 * 1440
     from public.recurring_bills b join public.items i on i.id = b.item_id
    where b.card_id = (select id from ids where name = 'cartao'));

insert into public.card_purchases (card_id, description, category, amount, installments, purchased_on, first_invoice)
select id, 'Fone', 'Compras', 100, 3, '2027-01-20', '2027-02-01' from ids where name = 'cartao';
insert into public.card_purchases (card_id, description, amount, purchased_on, first_invoice)
select id, 'Mercado', 50.5, '2027-02-05', '2027-03-01' from ids where name = 'cartao';

insert into checks select 'Compra no cartão não vira lançamento', count(*) = 0 from public.transactions;
insert into checks select 'Última fatura sai das parcelas',
  (select last_invoice = '2027-04-01' from public.card_purchases where description = 'Fone');
insert into checks select 'Centavos que sobram ficam na primeira parcela',
  (select public.card_invoice_total(id, '2027-02-10') = 33.34
      and public.card_invoice_total(id, '2027-03-10') = 33.33 + 50.5
      and public.card_invoice_total(id, '2027-04-10') = 33.33
      and public.card_invoice_total(id, '2027-05-10') = 0
     from ids where name = 'cartao');

insert into public.item_completions (item_id, occurrence_date)
select item_id, d::date from public.recurring_bills, unnest(array['2027-02-10', '2027-05-10']) d where card_id is not null;
insert into checks select 'Concluir na agenda paga o valor da fatura; vazia não gera saída',
  (select count(*) = 1 and min(amount) = 33.34 and min(category) = 'Cartão de crédito' from public.transactions);

insert into public.transactions (kind, amount, description, bill_id, bill_due_on)
select 'saida', 90, 'Fatura Roxinho', id, '2027-03-10' from public.recurring_bills where card_id is not null;
insert into checks select 'Pagar a fatura conclui na agenda',
  exists (select 1 from public.item_completions where occurrence_date = '2027-03-10');

do $$
begin
  insert into public.card_purchases (card_id, description, amount, first_invoice)
  select id, 'Dia errado', 10, '2027-02-15' from ids where name = 'cartao';
  insert into checks values ('Fatura fora do dia 1 é recusada', false);
exception when check_violation then
  insert into checks values ('Fatura fora do dia 1 é recusada', true);
end $$;
do $$
begin
  perform public.create_credit_card(' ROXINHO ', 1, 10, '2027-02-10');
  insert into checks values ('Cartão com nome repetido é recusado', false);
exception when unique_violation then
  insert into checks values ('Cartão com nome repetido é recusado', true);
end $$;
do $$
begin
  perform public.create_recurring_bill('De graça', 0, 10, '2027-02-10');
  insert into checks values ('Conta comum continua exigindo valor', false);
exception when check_violation then
  insert into checks values ('Conta comum continua exigindo valor', true);
end $$;

select public.update_credit_card(id, 'Roxo', 8, 15, '2027-04-15') from ids where name = 'cartao';
insert into checks select 'Alterar o cartão acompanha a fatura e o item',
  (select c.closing_day = 8 and b.name = 'Fatura Roxo' and b.due_day = 15 and i.title = 'Fatura Roxo' and i.date = '2027-04-15'
     from public.credit_cards c join public.recurring_bills b on b.card_id = c.id join public.items i on i.id = b.item_id);
insert into checks select 'Mudar o fechamento não mexe nas compras',
  (select first_invoice = '2027-02-01' from public.card_purchases where description = 'Fone');

select public.update_credit_card(id, 'Roxo', 8, 15, '2027-04-15', 2500.5, 35.9) from ids where name = 'cartao';
insert into checks select 'Limite e cashback do cartão são guardados',
  (select credit_limit = 2500.5 and cashback_balance = 35.9 from public.credit_cards);
select public.update_credit_card(id, 'Roxo', 8, 15, '2027-04-15') from ids where name = 'cartao';
insert into checks select 'Sem informar, o limite sai',
  (select credit_limit is null from public.credit_cards);
do $$
begin
  perform public.create_credit_card('Azul', 1, 10, '2027-02-10', 1, 0);
  insert into checks values ('Limite zero é recusado', false);
exception when check_violation then
  insert into checks values ('Limite zero é recusado', true);
end $$;
do $$
begin
  perform public.create_credit_card('Azul', 1, 10, '2027-02-10', 1, null, -1);
  insert into checks values ('Cashback negativo é recusado', false);
exception when check_violation then
  insert into checks values ('Cashback negativo é recusado', true);
end $$;

-- ------------------------------------------------------- importar a fatura
insert into ids select 'avulsa', id from public.card_purchases where description = 'Mercado';
insert into checks select 'Importar troca a avulsa e guarda compras e créditos',
  public.import_card_purchases((select id from ids where name = 'cartao'), '[
    {"kind":"compra","description":"Bicicleta","category":"Lazer","amount":300,"installments":3,"purchased_on":"2027-06-01","first_invoice":"2027-07-01"},
    {"kind":"estorno","description":"Estorno","category":null,"amount":-20.5,"installments":1,"purchased_on":"2027-06-02","first_invoice":"2027-07-01"}
  ]', array[(select id from ids where name = 'avulsa')]) = 2;
insert into checks select 'A avulsa trocada saiu',
  not exists (select 1 from public.card_purchases where description = 'Mercado');
insert into checks select 'O crédito abate a fatura',
  (select public.card_invoice_total(id, '2027-07-10') = 79.5 from ids where name = 'cartao');
do $$
begin
  perform public.import_card_purchases((select id from ids where name = 'cartao'), '[
    {"kind":"compra","description":"Boa","amount":10,"installments":1,"purchased_on":"2027-06-01","first_invoice":"2027-07-01"},
    {"kind":"compra","description":"Ruim","amount":-10,"installments":1,"purchased_on":"2027-06-01","first_invoice":"2027-07-01"}
  ]', array(select id from public.card_purchases));
  insert into checks values ('Compra negativa é recusada e nada muda', false);
exception when check_violation then
  insert into checks values ('Compra negativa é recusada e nada muda',
    (select count(*) = 3 from public.card_purchases));
end $$;
do $$
begin
  insert into public.card_purchases (card_id, kind, description, amount, installments, first_invoice)
  select id, 'cashback', 'Parcelado', -10, 2, '2027-07-01' from ids where name = 'cartao';
  insert into checks values ('Crédito parcelado é recusado', false);
exception when check_violation then
  insert into checks values ('Crédito parcelado é recusado', true);
end $$;
do $$
begin
  insert into public.card_purchases (card_id, description, amount, installments, first_invoice)
  select id, 'Fração', 0.02, 3, '2027-07-01' from ids where name = 'cartao';
  insert into checks values ('Parcela menor que um centavo é recusada', false);
exception when check_violation then
  insert into checks values ('Parcela menor que um centavo é recusada', true);
end $$;
delete from public.card_purchases where description = 'Estorno';

-- ---------------------------------------------------------------- usuária B
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000b","role":"authenticated"}', true);
insert into checks select 'B não vê cartões nem compras de A',
  (select count(*) from public.credit_cards) + (select count(*) from public.card_purchases) = 0;
insert into checks select 'B não soma a fatura de A',
  (select public.card_invoice_total(id, '2027-02-10') = 0 from ids where name = 'cartao');
delete from public.card_purchases;
delete from public.credit_cards;
do $$
begin
  perform public.import_card_purchases(id, '[{"kind":"compra","description":"No cartão de A","amount":10,"installments":1,"purchased_on":"2027-06-01","first_invoice":"2027-07-01"}]')
     from ids where name = 'cartao';
  insert into checks values ('B não importa no cartão de A', false);
exception when foreign_key_violation then
  insert into checks values ('B não importa no cartão de A', true);
end $$;
do $$
begin
  insert into public.card_purchases (card_id, description, amount, first_invoice)
  select id, 'No cartão de A', 10, '2027-02-01' from ids where name = 'cartao';
  insert into checks values ('B não compra no cartão de A', false);
exception when foreign_key_violation then
  insert into checks values ('B não compra no cartão de A', true);
end $$;
do $$
begin
  perform public.update_credit_card(id, 'Hack', 1, 1, '2027-03-01') from ids where name = 'cartao';
  insert into checks values ('B não altera o cartão de A', false);
exception when no_data_found then
  insert into checks values ('B não altera o cartão de A', true);
end $$;

reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
do $$
begin
  perform public.import_card_purchases(gen_random_uuid(), '[]');
  insert into checks values ('Anônimo não importa', false);
exception when insufficient_privilege then
  insert into checks values ('Anônimo não importa', true);
end $$;
do $$
begin
  perform 1 from public.card_purchases;
  insert into checks values ('Anônimo não lê compras', false);
exception when insufficient_privilege then
  insert into checks values ('Anônimo não lê compras', true);
end $$;
do $$
begin
  perform 1 from public.credit_cards;
  insert into checks values ('Anônimo não lê cartões', false);
exception when insufficient_privilege then
  insert into checks values ('Anônimo não lê cartões', true);
end $$;

-- ---------------------------------------------------------------- de volta à A
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000a","role":"authenticated"}', true);
delete from public.items where title = 'Fatura Roxo';
insert into checks select 'Excluir a fatura na agenda mantém o cartão e as compras',
  (select count(*) = 1 from public.credit_cards) and (select count(*) = 2 from public.card_purchases);
select public.update_credit_card(id, 'Roxo', 8, 15, '2027-04-15') from ids where name = 'cartao';
insert into checks select 'Salvar o cartão devolve a fatura',
  exists (select 1 from public.recurring_bills where card_id is not null);
delete from public.credit_cards;
insert into checks select 'Excluir o cartão tira compras, fatura e item, e mantém os pagamentos',
  not exists (select 1 from public.card_purchases)
  and not exists (select 1 from public.recurring_bills where card_id is not null)
  and not exists (select 1 from public.items where title = 'Fatura Roxo')
  and (select count(*) = 2 from public.transactions where bill_id is null);

reset role;
select name, ok from checks order by ok, name;

rollback;
