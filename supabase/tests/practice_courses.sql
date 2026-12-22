-- Teste de RLS e integridade dos cursos e idiomas (#41). Roda numa transação
-- desfeita no final.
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

insert into public.practice_courses (id, name, kind, platform, goal_unit, weekly_goal)
values ('00000000-0000-4000-e000-000000000001', 'Inglês', 'idioma', 'Duolingo', 'minutos', 150);
insert into public.practice_logs (course_id, minutes, note)
values ('00000000-0000-4000-e000-000000000001', 30, 'Unidade 4');
insert into public.practice_logs (course_id, lessons)
values ('00000000-0000-4000-e000-000000000001', 2);

insert into checks select 'A vê o próprio curso', count(*) = 1 from public.practice_courses;
insert into checks select 'A vê os próprios registros', count(*) = 2 from public.practice_logs;
insert into checks select 'user_id preenchido sozinho',
  bool_and(user_id = '00000000-0000-4000-a000-00000000000a') from public.practice_logs;
insert into checks select 'Registro nasce com a data de hoje',
  bool_and(practiced_on = current_date) from public.practice_logs;

do $$
begin
  insert into public.practice_courses (name, weekly_goal) values ('  INGLÊS ', 60);
  insert into checks values ('Curso repetido é recusado', false);
exception when unique_violation then
  insert into checks values ('Curso repetido é recusado', true);
end $$;

do $$
begin
  insert into public.practice_courses (name, weekly_goal) values ('Espanhol', 0);
  insert into checks values ('Meta zero é recusada', false);
exception when check_violation then
  insert into checks values ('Meta zero é recusada', true);
end $$;

do $$
begin
  insert into public.practice_logs (course_id, note)
  values ('00000000-0000-4000-e000-000000000001', 'sem tempo nem lições');
  insert into checks values ('Registro sem tempo nem lições é recusado', false);
exception when check_violation then
  insert into checks values ('Registro sem tempo nem lições é recusado', true);
end $$;

do $$
begin
  insert into public.practice_logs (course_id, minutes)
  values ('00000000-0000-4000-e000-000000000001', 2000);
  insert into checks values ('Mais de 24 h num registro é recusado', false);
exception when check_violation then
  insert into checks values ('Mais de 24 h num registro é recusado', true);
end $$;

do $$
begin
  update public.practice_logs set user_id = '00000000-0000-4000-a000-00000000000b';
  insert into checks values ('user_id do registro não pode ser trocado', false);
exception when insufficient_privilege then
  insert into checks values ('user_id do registro não pode ser trocado', true);
end $$;

update public.practice_logs set minutes = 45 where lessons = 2;
insert into checks select 'Registro pode ser corrigido',
  exists (select 1 from public.practice_logs where lessons = 2 and minutes = 45);

-- ---------------------------------------------------------------- usuária B
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000b","role":"authenticated"}', true);

insert into checks select 'B não vê cursos de A', count(*) = 0 from public.practice_courses;
insert into checks select 'B não vê registros de A', count(*) = 0 from public.practice_logs;

insert into public.practice_courses (name, weekly_goal) values ('Inglês', 5);
insert into checks select 'B pode ter um curso com o mesmo nome', count(*) = 1 from public.practice_courses;

do $$
begin
  insert into public.practice_logs (course_id, minutes)
  values ('00000000-0000-4000-e000-000000000001', 10);
  insert into checks values ('B não registra prática no curso de A', false);
exception when foreign_key_violation or insufficient_privilege then
  insert into checks values ('B não registra prática no curso de A', true);
end $$;

update public.practice_courses set weekly_goal = 1 where id = '00000000-0000-4000-e000-000000000001';
delete from public.practice_logs;

-- ---------------------------------------------------------------- anônimo
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);

do $$
begin
  perform 1 from public.practice_logs;
  insert into checks values ('Anônimo não lê registros', false);
exception when insufficient_privilege then
  insert into checks values ('Anônimo não lê registros', true);
end $$;

-- ---------------------------------------------------------------- de volta à A
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000a","role":"authenticated"}', true);

insert into checks select 'B não alterou a meta de A',
  (select weekly_goal = 150 from public.practice_courses);
insert into checks select 'B não apagou os registros de A', count(*) = 2 from public.practice_logs;

delete from public.practice_courses where id = '00000000-0000-4000-e000-000000000001';
insert into checks select 'Excluir o curso leva os registros', count(*) = 0 from public.practice_logs;

reset role;
select name, ok from checks order by ok, name;

rollback;
