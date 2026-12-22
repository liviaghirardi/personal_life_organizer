-- Teste de RLS e integridade do financeiro (lançamentos, orçamentos e metas).
-- Roda numa transação desfeita no final.
--   npm run db:test-rls
-- Cada linha do resultado é uma checagem; todas devem vir com ok = true.

begin;

create temp table checks (name text, ok boolean) on commit drop;
grant all on checks to authenticated, anon;

insert into auth.users (id, email, aud, role)
values
  ('00000000-0000-4000-a000-00000000000a', 'teste-a@lune.invalid', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-a000-00000000000b', 'teste-b@lune.invalid', 'authenticated', 'authenticated');

-- ---------------------------------------------------------------- usuária A
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000a","role":"authenticated"}', true);

insert into public.financial_goals (id, name, target_amount, target_date, starting_amount)
values ('00000000-0000-4000-f000-000000000001', 'Reserva de emergência', 4000, '2027-12-31', 1000);
insert into public.budgets (category, monthly_limit)
values ('Alimentação', 250), ('Transporte', 220);
insert into public.transactions (kind, amount, description, category, occurred_on)
values
  ('entrada', 1680, 'Salário', 'Salário', '2026-12-05'),
  ('saida', 49.90, 'Mercado', 'alimentação ', '2026-12-10');
insert into public.transactions (id, kind, amount, description, goal_id)
values ('00000000-0000-4000-f000-000000000011', 'saida', 250, 'Aporte da reserva',
  '00000000-0000-4000-f000-000000000001');

insert into checks select 'A vê as próprias metas', count(*) = 1 from public.financial_goals;
insert into checks select 'A vê os próprios orçamentos', count(*) = 2 from public.budgets;
insert into checks select 'A vê os próprios lançamentos', count(*) = 3 from public.transactions;
insert into checks select 'user_id preenchido sozinho',
  bool_and(user_id = '00000000-0000-4000-a000-00000000000a') from public.transactions;
insert into checks select 'Valor guarda centavos exatos',
  (select amount = 49.90 from public.transactions where description = 'Mercado');
insert into checks select 'Saída encontra o orçamento pela categoria normalizada',
  exists (select 1 from public.transactions t join public.budgets b
    on lower(btrim(t.category)) = lower(btrim(b.category)) where t.description = 'Mercado');

do $$
begin
  insert into public.budgets (category, monthly_limit) values ('  ALIMENTAÇÃO', 300);
  insert into checks values ('Orçamento repetido para a categoria é recusado', false);
exception when unique_violation then
  insert into checks values ('Orçamento repetido para a categoria é recusado', true);
end $$;

do $$
begin
  insert into public.financial_goals (name, target_amount) values ('reserva de EMERGÊNCIA ', 100);
  insert into checks values ('Meta com nome repetido é recusada', false);
exception when unique_violation then
  insert into checks values ('Meta com nome repetido é recusada', true);
end $$;

do $$
begin
  insert into public.transactions (kind, amount, description) values ('saida', 0, 'Nada');
  insert into checks values ('Lançamento com valor zero é recusado', false);
exception when check_violation then
  insert into checks values ('Lançamento com valor zero é recusado', true);
end $$;

do $$
begin
  insert into public.transactions (kind, amount, description) values ('saida', -10, 'Negativo');
  insert into checks values ('Lançamento com valor negativo é recusado', false);
exception when check_violation then
  insert into checks values ('Lançamento com valor negativo é recusado', true);
end $$;

do $$
begin
  insert into public.transactions (kind, amount, description) values ('entrada', 10, '   ');
  insert into checks values ('Lançamento sem descrição é recusado', false);
exception when check_violation then
  insert into checks values ('Lançamento sem descrição é recusado', true);
end $$;

do $$
begin
  insert into public.budgets (category, monthly_limit) values ('Lazer', 0);
  insert into checks values ('Orçamento com limite zero é recusado', false);
exception when check_violation then
  insert into checks values ('Orçamento com limite zero é recusado', true);
end $$;

do $$
begin
  insert into public.financial_goals (name, target_amount, starting_amount) values ('Viagem', 1200, -1);
  insert into checks values ('Meta com valor inicial negativo é recusada', false);
exception when check_violation then
  insert into checks values ('Meta com valor inicial negativo é recusada', true);
end $$;

-- ---------------------------------------------------------------- usuária B
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000b","role":"authenticated"}', true);

insert into checks select 'B não vê as metas de A', count(*) = 0 from public.financial_goals;
insert into checks select 'B não vê os orçamentos de A', count(*) = 0 from public.budgets;
insert into checks select 'B não vê os lançamentos de A', count(*) = 0 from public.transactions;

update public.budgets set monthly_limit = 1;
update public.transactions set amount = 1;
delete from public.transactions;
delete from public.financial_goals;

do $$
begin
  insert into public.transactions (kind, amount, description, goal_id)
  values ('saida', 10, 'Aporte na meta de A', '00000000-0000-4000-f000-000000000001');
  insert into checks values ('B não liga lançamento à meta de A', false);
exception when foreign_key_violation then
  insert into checks values ('B não liga lançamento à meta de A', true);
end $$;

do $$
begin
  insert into public.transactions (user_id, kind, amount, description)
  values ('00000000-0000-4000-a000-00000000000a', 'saida', 10, 'Em nome de A');
  insert into checks values ('B não cria lançamento em nome de A', false);
exception when insufficient_privilege then
  insert into checks values ('B não cria lançamento em nome de A', true);
end $$;

-- ---------------------------------------------------------------- anônimo
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);

do $$
begin
  perform 1 from public.transactions;
  insert into checks values ('Anônimo não lê lançamentos', false);
exception when insufficient_privilege then
  insert into checks values ('Anônimo não lê lançamentos', true);
end $$;

-- ---------------------------------------------------------------- de volta à A
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000a","role":"authenticated"}', true);

insert into checks select 'B não alterou os orçamentos de A',
  (select bool_and(monthly_limit > 1) from public.budgets);
insert into checks select 'B não apagou nada de A',
  (select count(*) = 3 from public.transactions) and (select count(*) = 1 from public.financial_goals);

delete from public.financial_goals where id = '00000000-0000-4000-f000-000000000001';
insert into checks select 'Excluir a meta mantém o aporte, sem ligação',
  (select goal_id is null from public.transactions where id = '00000000-0000-4000-f000-000000000011');

reset role;
select name, ok from checks order by ok, name;

rollback;
