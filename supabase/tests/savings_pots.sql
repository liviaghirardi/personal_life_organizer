-- Teste dos cofrinhos e das reservas. Roda numa transação desfeita no final.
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

insert into public.savings_pots (id, name, starting_amount)
values ('00000000-0000-4000-f000-000000000021', 'Viagem', 100);
insert into public.financial_goals (id, name, target_amount)
values ('00000000-0000-4000-f000-000000000001', 'Reserva', 4000);
insert into public.transactions (id, kind, amount, description, pot_id)
values ('00000000-0000-4000-f000-000000000031', 'saida', 50, 'Guardado', '00000000-0000-4000-f000-000000000021');
insert into public.transactions (id, kind, amount, description, goal_id)
values ('00000000-0000-4000-f000-000000000032', 'saida', 70, 'Aporte', '00000000-0000-4000-f000-000000000001');
insert into public.transactions (id, kind, amount, description)
values ('00000000-0000-4000-f000-000000000033', 'saida', 30, 'Mercado');

insert into checks select 'Ligado a um cofrinho é reserva',
  (select is_reserve from public.transactions where id = '00000000-0000-4000-f000-000000000031');
insert into checks select 'Ligado a uma meta é reserva',
  (select is_reserve from public.transactions where id = '00000000-0000-4000-f000-000000000032');
insert into checks select 'Gasto comum não é reserva',
  (select not is_reserve from public.transactions where id = '00000000-0000-4000-f000-000000000033');

update public.transactions set is_reserve = true where id = '00000000-0000-4000-f000-000000000033';
insert into checks select 'Gasto pode virar reserva sem cofrinho',
  (select is_reserve and pot_id is null from public.transactions where id = '00000000-0000-4000-f000-000000000033');
update public.transactions set is_reserve = false, pot_id = null where id = '00000000-0000-4000-f000-000000000031';
insert into checks select 'Reserva pode virar gasto',
  (select not is_reserve from public.transactions where id = '00000000-0000-4000-f000-000000000031');
update public.transactions set pot_id = '00000000-0000-4000-f000-000000000021' where id = '00000000-0000-4000-f000-000000000031';

do $$
begin
  update public.transactions set goal_id = '00000000-0000-4000-f000-000000000001'
   where id = '00000000-0000-4000-f000-000000000031';
  insert into checks values ('Meta e cofrinho juntos são recusados', false);
exception when check_violation then
  insert into checks values ('Meta e cofrinho juntos são recusados', true);
end $$;

do $$
begin
  insert into public.savings_pots (name) values (' VIAGEM ');
  insert into checks values ('Cofrinho com nome repetido é recusado', false);
exception when unique_violation then
  insert into checks values ('Cofrinho com nome repetido é recusado', true);
end $$;

select public.create_recurring_bill('Luz', 90, 10, '2027-01-10');
do $$
begin
  insert into public.transactions (kind, amount, description, bill_id, bill_due_on, is_reserve)
  select 'saida', 90, 'Luz', id, '2027-01-10', true from public.recurring_bills;
  insert into checks values ('Pagamento de conta não é reserva', false);
exception when check_violation then
  insert into checks values ('Pagamento de conta não é reserva', true);
end $$;

-- ---------------------------------------------------------------- usuária B
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000b","role":"authenticated"}', true);
insert into checks select 'B não vê os cofrinhos de A', count(*) = 0 from public.savings_pots;
update public.savings_pots set starting_amount = 1;
delete from public.savings_pots;
do $$
begin
  insert into public.transactions (kind, amount, description, pot_id)
  values ('saida', 10, 'No cofrinho de A', '00000000-0000-4000-f000-000000000021');
  insert into checks values ('B não guarda no cofrinho de A', false);
exception when foreign_key_violation then
  insert into checks values ('B não guarda no cofrinho de A', true);
end $$;

reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
do $$
begin
  perform 1 from public.savings_pots;
  insert into checks values ('Anônimo não lê cofrinhos', false);
exception when insufficient_privilege then
  insert into checks values ('Anônimo não lê cofrinhos', true);
end $$;

-- ---------------------------------------------------------------- de volta à A
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000a","role":"authenticated"}', true);
insert into checks select 'B não mexeu no cofrinho de A',
  (select starting_amount = 100 from public.savings_pots);
delete from public.savings_pots;
delete from public.financial_goals;
insert into checks select 'Excluir cofrinho ou meta mantém a reserva',
  (select count(*) = 2 from public.transactions
    where is_reserve and pot_id is null and goal_id is null
      and id in ('00000000-0000-4000-f000-000000000031', '00000000-0000-4000-f000-000000000032'));

reset role;
select name, ok from checks order by ok, name;

rollback;
