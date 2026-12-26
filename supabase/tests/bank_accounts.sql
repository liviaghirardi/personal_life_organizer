-- Teste das contas bancárias: conta principal, saldo, transferências e RLS.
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

insert into public.transactions (kind, amount, description, occurred_on) values ('saida', 5, 'Antes das contas', '2027-01-10');
insert into checks select 'Sem conta cadastrada, lançamento fica sem conta',
  (select account_id is null from public.transactions);

insert into public.bank_accounts (id, name, starting_amount, starting_on) values
  ('00000000-0000-4000-f000-0000000000c1', 'Banco', 1000, '2027-01-10');
insert into public.bank_accounts (id, name, starting_amount, starting_on) values
  ('00000000-0000-4000-f000-0000000000c2', 'Carteira', -20, '2027-01-10');
insert into checks select 'A primeira conta é a principal, e só ela',
  (select string_agg(name, ',') = 'Banco' from public.bank_accounts where is_default);

insert into public.transactions (kind, amount, description, occurred_on) values ('entrada', 100, 'Vai para a principal', '2027-01-11');
insert into public.transactions (kind, amount, description, occurred_on, account_id) values ('saida', 7, 'Sem conta', '2027-01-11', null);
insert into checks select 'Sem informar, usa a principal; null fica sem conta',
  (select count(*) = 1 from public.transactions where account_id = '00000000-0000-4000-f000-0000000000c1')
  and (select account_id is null from public.transactions where description = 'Sem conta');

insert into public.savings_pots (id, name) values ('00000000-0000-4000-f000-000000000021', 'Viagem');
insert into public.transactions (kind, amount, description, occurred_on, pot_id) values
  ('saida', 300, 'Guardar', '2027-01-12', '00000000-0000-4000-f000-000000000021'),
  ('entrada', 50, 'Retirar', '2027-01-13', '00000000-0000-4000-f000-000000000021');
insert into checks select 'Guardar no cofrinho desconta do saldo; retirar devolve',
  (select balance = 850 from public.account_balances('2027-01-31') where account_id = '00000000-0000-4000-f000-0000000000c1');

insert into public.transactions (kind, amount, description, occurred_on) values
  ('saida', 400, 'Já estava no saldo', '2027-01-09'),
  ('saida', 60, 'Futuro', '2027-02-05');
insert into checks select 'Antes do saldo inicial ou depois de hoje não conta',
  (select balance = 850 from public.account_balances('2027-01-31') where account_id = '00000000-0000-4000-f000-0000000000c1');

insert into public.account_transfers (from_account_id, to_account_id, amount, occurred_on)
values ('00000000-0000-4000-f000-0000000000c1', '00000000-0000-4000-f000-0000000000c2', 200, '2027-01-15');
insert into checks select 'Transferência muda os dois saldos',
  (select array_agg(balance order by balance) = array[180, 650]::numeric[] from public.account_balances('2027-01-31'));

do $$
begin
  insert into public.account_transfers (from_account_id, to_account_id, amount)
  values ('00000000-0000-4000-f000-0000000000c1', '00000000-0000-4000-f000-0000000000c1', 1);
  insert into checks values ('Transferir para a mesma conta é recusado', false);
exception when check_violation then
  insert into checks values ('Transferir para a mesma conta é recusado', true);
end $$;
do $$
begin
  insert into public.bank_accounts (name) values (' banco ');
  insert into checks values ('Conta com nome repetido é recusada', false);
exception when unique_violation then
  insert into checks values ('Conta com nome repetido é recusada', true);
end $$;

-- Concluir uma conta fixa na agenda paga pela conta principal.
select public.create_recurring_bill('Luz', 90, 20, '2027-01-20');
insert into public.item_completions (item_id, occurrence_date) select item_id, '2027-01-20' from public.recurring_bills;
insert into checks select 'Pagamento pela agenda sai da conta principal',
  (select account_id = '00000000-0000-4000-f000-0000000000c1' from public.transactions where description = 'Luz');

update public.bank_accounts set is_default = true where name = 'Carteira';
insert into checks select 'Trocar a principal tira a anterior',
  (select string_agg(name, ',') = 'Carteira' from public.bank_accounts where is_default);
update public.transactions set account_id = '00000000-0000-4000-f000-0000000000c2' where description = 'Luz';
insert into checks select 'A conta de um lançamento pode ser trocada',
  (select balance = 90 from public.account_balances('2027-01-31') where account_id = '00000000-0000-4000-f000-0000000000c2');

-- ---------------------------------------------------------------- usuária B
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000b","role":"authenticated"}', true);
insert into checks select 'B não vê contas, transferências nem saldos de A',
  (select count(*) from public.bank_accounts) + (select count(*) from public.account_transfers)
  + (select count(*) from public.account_balances('2027-01-31')) = 0;
delete from public.account_transfers;
delete from public.bank_accounts;
insert into public.transactions (kind, amount, description) values ('saida', 1, 'De B');
insert into checks select 'A principal de A não vale para B', (select account_id is null from public.transactions);
do $$
begin
  insert into public.transactions (kind, amount, description, account_id)
  values ('saida', 1, 'Na conta de A', '00000000-0000-4000-f000-0000000000c1');
  insert into checks values ('B não lança na conta de A', false);
exception when foreign_key_violation then
  insert into checks values ('B não lança na conta de A', true);
end $$;
do $$
begin
  insert into public.account_transfers (from_account_id, to_account_id, amount)
  values ('00000000-0000-4000-f000-0000000000c1', '00000000-0000-4000-f000-0000000000c2', 1);
  insert into checks values ('B não transfere entre contas de A', false);
exception when foreign_key_violation then
  insert into checks values ('B não transfere entre contas de A', true);
end $$;

reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
do $$
begin
  perform 1 from public.bank_accounts;
  insert into checks values ('Anônimo não lê contas bancárias', false);
exception when insufficient_privilege then
  insert into checks values ('Anônimo não lê contas bancárias', true);
end $$;
do $$
begin
  perform 1 from public.account_transfers;
  insert into checks values ('Anônimo não lê transferências', false);
exception when insufficient_privilege then
  insert into checks values ('Anônimo não lê transferências', true);
end $$;

-- ---------------------------------------------------------------- de volta à A
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000a","role":"authenticated"}', true);
delete from public.bank_accounts where name = 'Carteira';
insert into checks select 'Excluir uma conta não muda o saldo da outra',
  (select balance = 650 from public.account_balances('2027-01-31'));
insert into checks select 'Excluir a principal promove a que sobrou e mantém os lançamentos',
  (select is_default from public.bank_accounts)
  and (select account_id is null from public.transactions where description = 'Luz');

reset role;
delete from auth.users where id = '00000000-0000-4000-a000-00000000000a';
insert into checks select 'Excluir a pessoa apaga tudo',
  not exists (select 1 from public.bank_accounts where user_id = '00000000-0000-4000-a000-00000000000a');
select name, ok from checks order by ok, name;

rollback;
