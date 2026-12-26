-- Teste de RLS e integridade da dieta (refeições, marcações e água).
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

insert into public.meals (id, name, at_time)
values
  ('00000000-0000-4000-d000-000000000001', 'Café da manhã', '07:30'),
  ('00000000-0000-4000-d000-000000000002', 'Almoço', '12:30');
insert into public.meal_checks (meal_id, day)
values ('00000000-0000-4000-d000-000000000001', '2026-12-30');

insert into checks select 'A vê as próprias refeições', count(*) = 2 from public.meals;
insert into checks select 'A vê as próprias marcações', count(*) = 1 from public.meal_checks;
insert into checks select 'user_id da marcação preenchido sozinho',
  (select user_id = '00000000-0000-4000-a000-00000000000a' from public.meal_checks);

do $$
begin
  insert into public.meal_checks (meal_id, day)
  values ('00000000-0000-4000-d000-000000000001', '2026-12-30');
  insert into checks values ('Marcar a mesma refeição duas vezes no dia é recusado', false);
exception when unique_violation then
  insert into checks values ('Marcar a mesma refeição duas vezes no dia é recusado', true);
end $$;

do $$
begin
  insert into public.meals (name, at_time) values ('   ', '10:00');
  insert into checks values ('Refeição sem nome é recusada', false);
exception when check_violation then
  insert into checks values ('Refeição sem nome é recusada', true);
end $$;

-- Água sem preferências: meta padrão de 2 litros.
select public.add_water('2026-12-30', 250);
select public.add_water('2026-12-30', 250);
insert into checks select 'add_water soma no dia, com a meta padrão',
  (select ml = 500 and goal_ml = 2000 from public.water_days where day = '2026-12-30');

select public.add_water('2026-12-30', -1000);
insert into checks select 'add_water não deixa ficar negativo',
  (select ml = 0 from public.water_days where day = '2026-12-30');

insert into public.diet_settings (water_goal_ml, glass_ml) values (2500, 300);
select public.add_water('2026-12-30', 300);
insert into checks select 'add_water usa a meta atual',
  (select ml = 300 and goal_ml = 2500 from public.water_days where day = '2026-12-30');

do $$
begin
  perform public.add_water('2026-12-30', 99999);
  insert into checks values ('add_water recusa quantidade absurda', false);
exception when invalid_parameter_value then
  insert into checks values ('add_water recusa quantidade absurda', true);
end $$;

do $$
begin
  update public.diet_settings set water_goal_ml = 50;
  insert into checks values ('Meta de água muito baixa é recusada', false);
exception when check_violation then
  insert into checks values ('Meta de água muito baixa é recusada', true);
end $$;

-- ---------------------------------------------------------------- usuária B
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000b","role":"authenticated"}', true);

insert into checks select 'B não vê as refeições de A', count(*) = 0 from public.meals;
insert into checks select 'B não vê as marcações de A', count(*) = 0 from public.meal_checks;
insert into checks select 'B não vê a água de A', count(*) = 0 from public.water_days;
insert into checks select 'B não vê as preferências de A', count(*) = 0 from public.diet_settings;

do $$
begin
  insert into public.meal_checks (meal_id, day)
  values ('00000000-0000-4000-d000-000000000002', '2026-12-30');
  insert into checks values ('B não marca refeição de A', false);
exception when foreign_key_violation or insufficient_privilege then
  insert into checks values ('B não marca refeição de A', true);
end $$;

update public.meals set name = 'Invadido';
delete from public.meal_checks;
select public.add_water('2026-12-30', 250);
insert into checks select 'água de B fica separada',
  (select count(*) = 1 and bool_and(user_id = '00000000-0000-4000-a000-00000000000b')
     from public.water_days);

-- ---------------------------------------------------------------- de volta a A
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000a","role":"authenticated"}', true);

insert into checks select 'B não alterou as refeições de A',
  not exists (select 1 from public.meals where name = 'Invadido');
insert into checks select 'B não apagou as marcações de A', count(*) = 1 from public.meal_checks;
insert into checks select 'água de A não mudou',
  (select ml = 300 from public.water_days where day = '2026-12-30');

delete from public.meals where id = '00000000-0000-4000-d000-000000000001';
insert into checks select 'Excluir a refeição apaga as marcações dela', count(*) = 0 from public.meal_checks;

-- ---------------------------------------------------------------- anônimo
reset role;
set local role anon;
do $$
begin
  perform 1 from public.meals;
  insert into checks values ('Anônimo não lê refeições', false);
exception when insufficient_privilege then
  insert into checks values ('Anônimo não lê refeições', true);
end $$;
do $$
begin
  perform public.add_water('2026-12-30', 250);
  insert into checks values ('Anônimo não chama add_water', false);
exception when insufficient_privilege then
  insert into checks values ('Anônimo não chama add_water', true);
end $$;

reset role;
select name, ok from checks;

rollback;
