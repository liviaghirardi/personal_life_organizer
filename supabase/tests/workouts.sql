-- Teste de RLS e integridade do treino (plano semanal e séries).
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

insert into public.workout_exercises (id, weekday, name, target_sets, target_reps)
values
  ('00000000-0000-4000-e000-000000000001', 0, 'Agachamento', 3, '8 a 12'),
  ('00000000-0000-4000-e000-000000000002', 2, 'Supino', 4, '10');
insert into public.workout_sets (exercise_id, exercise_name, done_on, reps, load_kg)
values
  ('00000000-0000-4000-e000-000000000001', 'Agachamento', '2026-12-21', 10, 40),
  ('00000000-0000-4000-e000-000000000001', 'Agachamento', '2026-12-28', 10, 42.5);
insert into public.workout_sets (exercise_name, done_on, reps)
values ('Prancha', '2026-12-28', 1);

insert into checks select 'A vê o próprio plano', count(*) = 2 from public.workout_exercises;
insert into checks select 'A vê as próprias séries', count(*) = 3 from public.workout_sets;
insert into checks select 'Carga guarda meio quilo',
  (select load_kg = 42.5 from public.workout_sets where done_on = '2026-12-28' and reps = 10);
insert into checks select 'Série sem carga é peso do corpo',
  (select load_kg is null from public.workout_sets where exercise_name = 'Prancha');

do $$
begin
  insert into public.workout_exercises (weekday, name) values (7, 'Corrida');
  insert into checks values ('Dia da semana fora de 0 a 6 é recusado', false);
exception when check_violation then
  insert into checks values ('Dia da semana fora de 0 a 6 é recusado', true);
end $$;

do $$
begin
  insert into public.workout_sets (exercise_name, reps) values ('Supino', 0);
  insert into checks values ('Série com zero repetições é recusada', false);
exception when check_violation then
  insert into checks values ('Série com zero repetições é recusada', true);
end $$;

do $$
begin
  insert into public.workout_sets (exercise_name, reps, load_kg) values ('Supino', 10, -5);
  insert into checks values ('Carga negativa é recusada', false);
exception when check_violation then
  insert into checks values ('Carga negativa é recusada', true);
end $$;

update public.workout_sets set reps = 12 where done_on = '2026-12-28' and reps = 10;
insert into checks select 'Dá para corrigir repetições da série',
  exists (select 1 from public.workout_sets where done_on = '2026-12-28' and reps = 12);

do $$
begin
  update public.workout_sets set done_on = '2026-01-01';
  insert into checks values ('Data da série não se edita', false);
exception when insufficient_privilege then
  insert into checks values ('Data da série não se edita', true);
end $$;

update public.workout_exercises set name = 'Agachamento livre'
 where id = '00000000-0000-4000-e000-000000000001';
insert into checks select 'Renomear o exercício renomeia as séries dele',
  (select count(*) = 2 from public.workout_sets where exercise_name = 'Agachamento livre');
insert into checks select 'Renomear não mexe nas séries de outros exercícios',
  exists (select 1 from public.workout_sets where exercise_name = 'Prancha');

-- ---------------------------------------------------------------- usuária B
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000b","role":"authenticated"}', true);

insert into checks select 'B não vê o plano de A', count(*) = 0 from public.workout_exercises;
insert into checks select 'B não vê as séries de A', count(*) = 0 from public.workout_sets;

do $$
begin
  insert into public.workout_sets (exercise_id, exercise_name, reps)
  values ('00000000-0000-4000-e000-000000000002', 'Supino', 10);
  insert into checks values ('B não registra série no exercício de A', false);
exception when foreign_key_violation or insufficient_privilege then
  insert into checks values ('B não registra série no exercício de A', true);
end $$;

update public.workout_exercises set name = 'Invadido';
delete from public.workout_sets;

-- Renomear um exercício de B não mexe nas séries de A.
insert into public.workout_exercises (id, weekday, name)
values ('00000000-0000-4000-e000-0000000000b1', 1, 'Remada');
update public.workout_exercises set name = 'Remada curvada';

-- ---------------------------------------------------------------- de volta a A
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000a","role":"authenticated"}', true);

insert into checks select 'B não alterou o plano de A',
  not exists (select 1 from public.workout_exercises where name = 'Invadido');
insert into checks select 'B não apagou as séries de A', count(*) = 3 from public.workout_sets;

delete from public.workout_exercises where id = '00000000-0000-4000-e000-000000000001';
insert into checks select 'Tirar o exercício do plano mantém as séries, sem a ligação',
  (select count(*) = 2 and bool_and(exercise_id is null)
     from public.workout_sets where exercise_name = 'Agachamento livre');

-- ---------------------------------------------------------------- anônimo
reset role;
set local role anon;
do $$
begin
  perform 1 from public.workout_sets;
  insert into checks values ('Anônimo não lê séries', false);
exception when insufficient_privilege then
  insert into checks values ('Anônimo não lê séries', true);
end $$;

reset role;
select name, ok from checks;

rollback;
