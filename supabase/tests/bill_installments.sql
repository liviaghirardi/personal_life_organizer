-- Teste das contas que terminam na última parcela.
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
insert into ids select 'sofa', id from public.create_recurring_bill(
  'Sofá', 150, 31, '2027-01-31', 'Moradia', 1, 10, '2027-02-01');
insert into ids select 'luz', id from public.create_recurring_bill('Luz', 90, 10, '2027-01-10');

create function pg_temp.regra(p_name text) returns text language sql as $$
  select i.date || ' ' || i.rrule from public.recurring_bills b join public.items i on i.id = b.item_id
   where b.id = (select id from ids where name = p_name);
$$;

insert into checks select 'A agenda para no vencimento da última parcela',
  pg_temp.regra('sofa') = '2027-01-31 FREQ=MONTHLY;BYMONTHDAY=28,29,30,31;BYSETPOS=-1;UNTIL=20270228';
insert into checks select 'Conta sem parcelas continua sem fim',
  pg_temp.regra('luz') = '2027-01-10 FREQ=MONTHLY;BYMONTHDAY=10'
  and (select installments is null and last_installment is null
         from public.recurring_bills where name = 'Luz');

select public.create_recurring_bill('Sofá', 80, 5, '2027-01-05', null, 1, 3, '2027-03-01');
insert into checks select 'Parcelamentos podem repetir o nome',
  (select count(*) = 2 from public.recurring_bills where name = 'Sofá');

create function pg_temp.recusa(p_name text, p_sql text) returns void language plpgsql as $$
begin
  execute p_sql;
  insert into checks values (p_name, false);
exception when check_violation or invalid_parameter_value then
  insert into checks values (p_name, true);
end $$;
select pg_temp.recusa('Última parcela não vem antes da primeira',
  $q$select public.create_recurring_bill('X', 1, 5, '2027-03-05', null, 1, 3, '2027-02-01')$q$);
select pg_temp.recusa('Total de parcelas pede o mês da última',
  $q$select public.create_recurring_bill('X', 1, 5, '2027-03-05', null, 1, 3)$q$);
select pg_temp.recusa('Mês da última pede o total de parcelas',
  $q$select public.create_recurring_bill('X', 1, 5, '2027-03-05', null, 1, null, '2027-05-01')$q$);
select pg_temp.recusa('Uma parcela só não é parcelamento',
  $q$select public.create_recurring_bill('X', 1, 5, '2027-03-05', null, 1, 1, '2027-03-01')$q$);
select public.create_one_off_bill('IPTU', 1, '2027-02-10');
select pg_temp.recusa('Gasto variável não tem parcelas',
  $q$update public.recurring_bills set installments = 2, last_installment = '2027-05-01'
      where name = 'IPTU'$q$);

-- Pagar e mudar o dia
insert into public.transactions (kind, amount, description, occurred_on, bill_id, bill_due_on)
select 'saida', 150, 'Sofá', '2027-01-30', id, '2027-01-31' from ids where name = 'sofa';
select public.update_recurring_bill((select id from ids where name = 'sofa'),
  'Sofá', 150, 15, 'Moradia', '2027-02-15', 10, '2027-02-01');
insert into checks select 'Mudar o dia mantém a última parcela',
  pg_temp.regra('sofa') = '2027-02-15 FREQ=MONTHLY;BYMONTHDAY=15;UNTIL=20270215'
  and (select installments = 10 and last_installment = '2027-02-01'
         from public.recurring_bills where id = (select id from ids where name = 'sofa'));
insert into checks select 'O pagamento anterior continua',
  exists (select 1 from public.transactions where bill_due_on = '2027-01-31' and bill_id is not null);

select public.update_recurring_bill((select id from ids where name = 'luz'),
  'Luz', 90, 10, null, null, 6, '2027-06-01');
insert into checks select 'Conta fixa vira parcelamento sem mudar o começo',
  pg_temp.regra('luz') = '2027-01-10 FREQ=MONTHLY;BYMONTHDAY=10;UNTIL=20270610';
select public.update_recurring_bill((select id from ids where name = 'luz'), 'Luz', 95, 10);
insert into checks select 'E volta a ser conta sem fim',
  pg_temp.regra('luz') = '2027-01-10 FREQ=MONTHLY;BYMONTHDAY=10';

update public.items set rrule = 'FREQ=MONTHLY;BYMONTHDAY=10;UNTIL=20271210'
 where id = (select item_id from public.recurring_bills where name = 'Luz');
select public.update_recurring_bill((select id from ids where name = 'luz'), 'Luz', 99, 10);
insert into checks select 'Mudar só o valor não mexe na repetição da agenda',
  pg_temp.regra('luz') like '%UNTIL=20271210';

-- ---------------------------------------------------------------- outros
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000b","role":"authenticated"}', true);
do $$
begin
  perform public.update_recurring_bill((select id from ids where name = 'sofa'), 'Hack', 1, 15, null, null, 2, '2027-02-01');
  insert into checks values ('B não altera o parcelamento de A', false);
exception when no_data_found then
  insert into checks values ('B não altera o parcelamento de A', true);
end $$;
reset role;
insert into checks select 'Anônimo não chama as funções',
  not has_function_privilege('anon', 'public.create_recurring_bill(text,numeric,integer,date,text,integer,integer,date)', 'execute')
  and not has_function_privilege('anon', 'public.update_recurring_bill(uuid,text,numeric,integer,text,date,integer,date)', 'execute')
  and not has_function_privilege('anon', 'public.bill_rrule_until(integer,date)', 'execute');

select name, ok from checks order by ok, name;

rollback;
