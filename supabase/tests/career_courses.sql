-- Teste dos cursos da carreira: progresso, certificado e RLS.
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

insert into public.career_courses (name) values ('React');
insert into public.career_courses (name, institution, hours, progress, completed_on, certificate_path, certificate_name)
values ('SQL', 'Alura', 40, 100, '2026-12-10',
  '00000000-0000-4000-a000-00000000000a/certificados/x-sql.pdf', 'sql.pdf');
insert into checks select 'Começa em 0%', (select progress = 0 from public.career_courses where name = 'React');
insert into checks select 'A vê os próprios cursos', count(*) = 2 from public.career_courses;

do $$
begin
  insert into public.career_courses (name, progress) values ('X', 101);
  insert into checks values ('Progresso até 100', false);
exception when check_violation then
  insert into checks values ('Progresso até 100', true);
end $$;

do $$
begin
  insert into public.career_courses (name, progress, completed_on) values ('X', 90, '2026-12-01');
  insert into checks values ('Data de conclusão só com 100%', false);
exception when check_violation then
  insert into checks values ('Data de conclusão só com 100%', true);
end $$;

do $$
begin
  insert into public.career_courses (name, certificate_path, certificate_name)
  values ('X', '00000000-0000-4000-a000-00000000000b/certificados/x.pdf', 'x.pdf');
  insert into checks values ('Certificado só na própria pasta', false);
exception when check_violation then
  insert into checks values ('Certificado só na própria pasta', true);
end $$;

do $$
begin
  insert into public.career_courses (user_id, name)
  values ('00000000-0000-4000-a000-00000000000b', 'Em nome de B');
  insert into checks values ('Não cria em nome de B', false);
exception when insufficient_privilege then
  insert into checks values ('Não cria em nome de B', true);
end $$;

-- ---------------------------------------------------------------- usuária B
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000b","role":"authenticated"}', true);
insert into checks select 'B não vê os cursos de A', count(*) = 0 from public.career_courses;
update public.career_courses set name = 'mudado';
delete from public.career_courses;

-- ---------------------------------------------------------------- anon
reset role;
set local role anon;
do $$
begin
  perform count(*) from public.career_courses;
  insert into checks values ('Anônimo não lê', false);
exception when insufficient_privilege then
  insert into checks values ('Anônimo não lê', true);
end $$;

-- ---------------------------------------------------------------- de volta a A
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000a","role":"authenticated"}', true);
insert into checks select 'B não mexeu nos cursos de A',
  (select count(*) = 2 and bool_and(name <> 'mudado') from public.career_courses);

reset role;
select name, ok from checks order by ok, name;

rollback;
