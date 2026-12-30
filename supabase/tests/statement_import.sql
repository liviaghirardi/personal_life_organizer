-- Teste da importação do extrato.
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
with a as (insert into public.bank_accounts (name, starting_amount, starting_on)
  values ('Banco', 100, '2027-01-01'), ('Outro', 0, '2027-01-01') returning id, name)
insert into ids select name, id from a;
with p as (insert into public.savings_pots (name, starting_amount) values ('Viagem', 500) returning id)
insert into ids select 'pote', id from p;
select public.create_credit_card('Roxo', 9, 18, '2027-02-18');
insert into ids select 'fatura', id from public.recurring_bills where card_id is not null;
-- Importado antes como saída comum
with t as (insert into public.transactions (kind, amount, description, occurred_on, account_id)
  values ('saida', 300, 'Pagamento de fatura', '2027-01-09', null) returning id)
insert into ids select 'antigo', id from t;

create function pg_temp.id(p text) returns uuid language sql as $$ select id from ids where name = p $$;

insert into checks select 'Importa todas as linhas', public.import_statement(pg_temp.id('Banco'),
  jsonb_build_array(
    jsonb_build_object('type', 'lancamento', 'kind', 'saida', 'amount', 40, 'description', 'Mercado',
      'category', 'Alimentação', 'occurred_on', '2027-01-05', 'external_id', 'op1'),
    jsonb_build_object('type', 'fatura', 'kind', 'saida', 'amount', 300, 'description', 'Pagamento de fatura',
      'occurred_on', '2027-01-09', 'external_id', 'op2',
      'bill_id', pg_temp.id('fatura'), 'bill_due_on', '2027-01-18'),
    jsonb_build_object('type', 'transferencia', 'kind', 'saida', 'amount', 70, 'description', 'Pix para mim',
      'occurred_on', '2027-01-10', 'external_id', 'op3', 'other_account_id', pg_temp.id('Outro')),
    jsonb_build_object('type', 'transferencia', 'kind', 'entrada', 'amount', 20, 'description', 'De fora',
      'occurred_on', '2027-01-11', 'external_id', 'op4'),
    jsonb_build_object('type', 'reserva', 'kind', 'saida', 'amount', 50, 'description', 'Guardado',
      'occurred_on', '2027-01-12', 'external_id', 'op5', 'pot_id', pg_temp.id('pote'), 'settled', true),
    jsonb_build_object('type', 'reserva', 'kind', 'entrada', 'amount', 10, 'description', 'Retirado',
      'occurred_on', '2027-01-20', 'external_id', 'op6', 'pot_id', pg_temp.id('pote'), 'settled', false),
    jsonb_build_object('type', 'reserva', 'kind', 'entrada', 'amount', 55, 'description', 'Retirado Básicos',
      'occurred_on', '2027-01-13', 'external_id', 'op7', 'pot_name', 'Básicos'),
    jsonb_build_object('type', 'reserva', 'kind', 'entrada', 'amount', 5, 'description', 'Retirado Básicos',
      'occurred_on', '2027-01-14', 'external_id', 'op8', 'pot_name', ' básicos ')
  ), array[pg_temp.id('antigo')]) = 8;

insert into checks select 'A linha antiga é substituída, sem repetir',
  not exists (select 1 from public.transactions where id = pg_temp.id('antigo'))
  and (select count(*) = 1 from public.transactions where description = 'Pagamento de fatura');
insert into checks select 'A fatura fica paga na agenda',
  exists (select 1 from public.item_completions c join public.recurring_bills b on b.item_id = c.item_id
           where b.id = pg_temp.id('fatura') and c.occurrence_date = '2027-01-18');
insert into checks select 'Transferência não é entrada nem saída',
  not exists (select 1 from public.transactions where external_id in ('op3', 'op4'));
insert into checks select 'A transferência sabe os dois lados',
  exists (select 1 from public.account_transfers where from_account_id = pg_temp.id('Banco')
    and to_account_id = pg_temp.id('Outro') and from_external_id = 'op3' and to_external_id is null)
  and exists (select 1 from public.account_transfers where from_account_id is null
    and to_account_id = pg_temp.id('Banco') and to_external_id = 'op4' and notes = 'De fora');
insert into checks select 'Saldos: 100 - 40 - 300 - 70 + 20 - 50 + 10 + 55 + 5',
  (select balance = -270 from public.account_balances('2027-01-31') where account_id = pg_temp.id('Banco'))
  and (select balance = 70 from public.account_balances('2027-01-31') where account_id = pg_temp.id('Outro'));

create function pg_temp.guardado(p text) returns numeric language sql as $$
  select p.starting_amount + coalesce(sum(case t.kind when 'saida' then t.amount else -t.amount end), 0)
    from public.savings_pots p left join public.transactions t on t.pot_id = p.id
   where p.name = $1 group by p.id;
$$;
insert into checks select 'O que o cofrinho já incluía não muda o saldo; o resto muda',
  pg_temp.guardado('Viagem') = 490;
insert into checks select 'Cofrinho novo não fica negativo nem repete',
  pg_temp.guardado('Básicos') = 0
  and (select count(*) = 1 from public.savings_pots where lower(name) = 'básicos');

do $$
begin
  perform public.import_statement(null, '[{"type":"lancamento","kind":"saida","amount":1,"description":"Meio","occurred_on":"2027-01-01"},{"type":"transferencia","kind":"saida","amount":1,"description":"x","occurred_on":"2027-01-01"}]');
  insert into checks values ('Se uma linha falha, nenhuma entra', false);
exception when null_value_not_allowed then
  insert into checks select 'Se uma linha falha, nenhuma entra',
    not exists (select 1 from public.transactions where description = 'Meio');
end $$;

select public.import_statement(null, '[]', array(select id from public.transactions));
insert into checks select 'Substituir só vale para lançamento comum',
  (select count(*) = 5 from public.transactions where is_reserve or bill_id is not null)
  and not exists (select 1 from public.transactions where description = 'Mercado');

-- ---------------------------------------------------------------- usuária B
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000b","role":"authenticated"}', true);
create function pg_temp.recusa(p_name text, p_account text, p_row jsonb) returns void language plpgsql as $$
begin
  perform public.import_statement(pg_temp.id(p_account), jsonb_build_array(p_row));
  insert into checks values (p_name, false);
exception when foreign_key_violation then
  insert into checks values (p_name, true);
end $$;
select pg_temp.recusa('B não importa na conta de A', 'Banco',
  '{"type":"lancamento","kind":"saida","amount":1,"description":"x","occurred_on":"2027-01-01"}');
select pg_temp.recusa('B não guarda no cofrinho de A', null, jsonb_build_object('type', 'reserva',
  'kind', 'saida', 'amount', 1, 'description', 'x', 'occurred_on', '2027-01-01', 'pot_id', pg_temp.id('pote'), 'settled', true));
select pg_temp.recusa('B não paga a fatura de A', null, jsonb_build_object('type', 'fatura',
  'kind', 'saida', 'amount', 1, 'description', 'x', 'occurred_on', '2027-01-01',
  'bill_id', pg_temp.id('fatura'), 'bill_due_on', '2027-03-18'));
select public.import_statement(null, '[]', array[(select id from ids where name = 'antigo')]);

reset role;
insert into checks select 'O cofrinho de A não mudou',
  (select starting_amount = 450 from public.savings_pots where id = pg_temp.id('pote'));
insert into checks select 'Anônimo não importa',
  not has_function_privilege('anon', 'public.import_statement(uuid,jsonb,uuid[])', 'execute');

select name, ok from checks order by ok, name;

rollback;
