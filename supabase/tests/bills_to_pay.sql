-- Teste dos gastos variáveis e das previsões de pagamento.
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
insert into ids select 'iptu', id from public.create_one_off_bill('IPTU', 600, '2027-02-10', 'Moradia', 3, '2027-02-05');
insert into ids select 'presente', id from public.create_one_off_bill('Presente', 80, '2027-02-12');

insert into checks select 'Gasto variável vira tarefa única na agenda',
  (select b.due_day is null and i.date = '2027-02-10' and i.rrule is null
      and i.area = 'financeiro' and i.reminder_minutes = 3 * 1440
     from public.recurring_bills b join public.items i on i.id = b.item_id
    where b.id = (select id from ids where name = 'iptu'));
insert into checks select 'Previsão é criada junto',
  (select planned_on = '2027-02-05' and due_on = '2027-02-10' from public.bill_plans);

select public.create_one_off_bill('Presente', 50, '2027-03-12');
insert into checks select 'Gastos variáveis podem repetir o nome',
  (select count(*) = 2 from public.recurring_bills where name = 'Presente');

select public.create_recurring_bill('Luz', 90, 10, '2027-02-10');
do $$
begin
  perform public.create_recurring_bill(' LUZ ', 90, 10, '2027-02-10');
  insert into checks values ('Conta fixa continua sem repetir o nome', false);
exception when unique_violation then
  insert into checks values ('Conta fixa continua sem repetir o nome', true);
end $$;

select public.update_one_off_bill((select id from ids where name = 'iptu'), 'IPTU 2027', 620, '2027-02-20', 'Moradia');
insert into checks select 'Mudar o vencimento leva o item e a previsão',
  (select b.name = 'IPTU 2027' and b.amount = 620 and i.date = '2027-02-20'
      and i.title = 'IPTU 2027' and p.due_on = '2027-02-20' and p.planned_on = '2027-02-05'
     from public.recurring_bills b join public.items i on i.id = b.item_id
     join public.bill_plans p on p.bill_id = b.id
    where b.id = (select id from ids where name = 'iptu'));

insert into public.transactions (kind, amount, description, occurred_on, bill_id, bill_due_on)
select 'saida', 610, 'IPTU 2027', '2027-02-04', id, '2027-02-20' from ids where name = 'iptu';
insert into checks select 'Pagar com outro valor e outro dia conclui na agenda',
  exists (select 1 from public.item_completions c join public.recurring_bills b on b.item_id = c.item_id
           where b.id = (select id from ids where name = 'iptu') and c.occurrence_date = '2027-02-20');

do $$
begin
  perform public.update_one_off_bill((select id from ids where name = 'iptu'), 'IPTU 2027', 620, '2027-03-01');
  insert into checks values ('Gasto pago não muda de vencimento', false);
exception when invalid_parameter_value then
  insert into checks values ('Gasto pago não muda de vencimento', true);
end $$;

insert into public.item_completions (item_id, occurrence_date)
select item_id, '2027-02-12' from public.recurring_bills where id = (select id from ids where name = 'presente');
insert into checks select 'Concluir na agenda registra o pagamento',
  exists (select 1 from public.transactions where bill_id = (select id from ids where name = 'presente') and amount = 80);

do $$
begin
  perform public.update_one_off_bill(id, 'Luz', 1, '2027-03-01') from public.recurring_bills where name = 'Luz';
  insert into checks values ('Conta fixa não é alterada como gasto variável', false);
exception when no_data_found then
  insert into checks values ('Conta fixa não é alterada como gasto variável', true);
end $$;

-- ---------------------------------------------------------------- usuária B
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000b","role":"authenticated"}', true);
insert into checks select 'B não vê as previsões de A', count(*) = 0 from public.bill_plans;
update public.bill_plans set planned_on = '2030-01-01';
delete from public.bill_plans;
do $$
begin
  insert into public.bill_plans (bill_id, due_on, planned_on)
  select id, '2027-02-12', '2027-02-11' from ids where name = 'presente';
  insert into checks values ('B não cria previsão na conta de A', false);
exception when foreign_key_violation then
  insert into checks values ('B não cria previsão na conta de A', true);
end $$;
do $$
begin
  perform public.update_one_off_bill((select id from ids where name = 'presente'), 'Hack', 1, '2027-02-12');
  insert into checks values ('B não altera o gasto de A', false);
exception when no_data_found then
  insert into checks values ('B não altera o gasto de A', true);
end $$;

reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
do $$
begin
  perform 1 from public.bill_plans;
  insert into checks values ('Anônimo não lê previsões', false);
exception when insufficient_privilege then
  insert into checks values ('Anônimo não lê previsões', true);
end $$;

-- ---------------------------------------------------------------- de volta à A
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000a","role":"authenticated"}', true);
insert into checks select 'B não mexeu na previsão de A',
  (select planned_on = '2027-02-05' from public.bill_plans);
delete from public.recurring_bills where id = (select id from ids where name = 'iptu');
insert into checks select 'Excluir o gasto tira a previsão e mantém o pagamento',
  (select not exists (select 1 from public.bill_plans)
      and exists (select 1 from public.transactions where description = 'IPTU 2027' and bill_id is null));

reset role;
select name, ok from checks order by ok, name;

rollback;
