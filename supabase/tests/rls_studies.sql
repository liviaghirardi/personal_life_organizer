-- Teste de RLS e integridade dos estudos (concursos, matérias, tópicos,
-- revisões e questões). Roda numa transação desfeita no final.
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

insert into public.contests (id, name, exam_date)
values ('00000000-0000-4000-c000-000000000001', 'Prefeitura de Itu', current_date + 90);
insert into public.contest_subjects (id, contest_id, name)
values
  ('00000000-0000-4000-c000-000000000011', '00000000-0000-4000-c000-000000000001', 'Português'),
  ('00000000-0000-4000-c000-000000000012', '00000000-0000-4000-c000-000000000001', 'Informática');
insert into public.contest_topics (id, subject_id, title, studied_on)
values
  ('00000000-0000-4000-c000-000000000021', '00000000-0000-4000-c000-000000000011', 'Crase', current_date),
  ('00000000-0000-4000-c000-000000000022', '00000000-0000-4000-c000-000000000012', 'Planilhas', null);
insert into public.items (id, title, area, date)
values
  ('00000000-0000-4000-c000-000000000031', 'Revisar crase (1 dia)', 'estudos', current_date + 1),
  ('00000000-0000-4000-c000-000000000032', 'Item solto da A', 'geral', current_date);
insert into public.topic_reviews (topic_id, item_id, interval_days)
values ('00000000-0000-4000-c000-000000000021', '00000000-0000-4000-c000-000000000031', 1);
insert into public.question_logs (subject_id, topic_id, correct, wrong)
values ('00000000-0000-4000-c000-000000000011', '00000000-0000-4000-c000-000000000021', 8, 2);

insert into checks select 'A vê o próprio concurso', count(*) = 1 from public.contests;
insert into checks select 'A vê as próprias matérias', count(*) = 2 from public.contest_subjects;
insert into checks select 'A vê os próprios tópicos', count(*) = 2 from public.contest_topics;
insert into checks select 'A vê a própria revisão', count(*) = 1 from public.topic_reviews;
insert into checks select 'A vê as próprias questões', count(*) = 1 from public.question_logs;
insert into checks select 'user_id preenchido sozinho', bool_and(user_id = '00000000-0000-4000-a000-00000000000a') from public.contest_topics;

do $$
begin
  insert into public.contest_subjects (contest_id, name) values ('00000000-0000-4000-c000-000000000001', '  português ');
  insert into checks values ('Matéria repetida no concurso é recusada', false);
exception when unique_violation then
  insert into checks values ('Matéria repetida no concurso é recusada', true);
end $$;

do $$
begin
  -- Planilhas é de Informática, não de Português.
  insert into public.question_logs (subject_id, topic_id, correct)
  values ('00000000-0000-4000-c000-000000000011', '00000000-0000-4000-c000-000000000022', 1);
  insert into checks values ('Tópico de outra matéria é recusado', false);
exception when foreign_key_violation then
  insert into checks values ('Tópico de outra matéria é recusado', true);
end $$;

do $$
begin
  insert into public.question_logs (subject_id, correct, wrong) values ('00000000-0000-4000-c000-000000000011', 0, 0);
  insert into checks values ('Registro sem questões é recusado', false);
exception when check_violation then
  insert into checks values ('Registro sem questões é recusado', true);
end $$;

-- ---------------------------------------------------------------- usuária B
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000b","role":"authenticated"}', true);

insert into checks select 'B não vê concursos da A', count(*) = 0 from public.contests;
insert into checks select 'B não vê matérias da A', count(*) = 0 from public.contest_subjects;
insert into checks select 'B não vê tópicos da A', count(*) = 0 from public.contest_topics;
insert into checks select 'B não vê revisões da A', count(*) = 0 from public.topic_reviews;
insert into checks select 'B não vê questões da A', count(*) = 0 from public.question_logs;

with u as (update public.contests set name = 'invadido' returning 1)
insert into checks select 'B não altera concursos da A', count(*) = 0 from u;
with d as (delete from public.contest_topics returning 1)
insert into checks select 'B não exclui tópicos da A', count(*) = 0 from d;

do $$
begin
  insert into public.contest_subjects (contest_id, name) values ('00000000-0000-4000-c000-000000000001', 'Intrusa');
  insert into checks values ('B não cria matéria no concurso da A', false);
exception when foreign_key_violation then
  insert into checks values ('B não cria matéria no concurso da A', true);
end $$;

do $$
begin
  insert into public.question_logs (subject_id, correct) values ('00000000-0000-4000-c000-000000000011', 5);
  insert into checks values ('B não registra questões na matéria da A', false);
exception when foreign_key_violation then
  insert into checks values ('B não registra questões na matéria da A', true);
end $$;

do $$
begin
  insert into public.contest_subjects (contest_id, name, user_id)
  values ('00000000-0000-4000-c000-000000000001', 'Fingindo ser A', '00000000-0000-4000-a000-00000000000a');
  insert into checks values ('B não cria matéria em nome da A', false);
exception when insufficient_privilege then
  insert into checks values ('B não cria matéria em nome da A', true);
end $$;

do $$
begin
  insert into public.contests (id, name) values ('00000000-0000-4000-c000-0000000000b1', 'Concurso da B');
  insert into public.contest_subjects (id, contest_id, name) values ('00000000-0000-4000-c000-0000000000b2', '00000000-0000-4000-c000-0000000000b1', 'Matéria da B');
  insert into public.contest_topics (id, subject_id, title) values ('00000000-0000-4000-c000-0000000000b3', '00000000-0000-4000-c000-0000000000b2', 'Tópico da B');
  -- Tenta ligar a revisão a um item da A.
  insert into public.topic_reviews (topic_id, item_id, interval_days)
  values ('00000000-0000-4000-c000-0000000000b3', '00000000-0000-4000-c000-000000000032', 7);
  insert into checks values ('B não liga revisão a item da A', false);
exception when foreign_key_violation then
  insert into checks values ('B não liga revisão a item da A', true);
end $$;

-- ---------------------------------------------------------------- anônimo
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);

do $$
begin
  perform 1 from public.contests;
  insert into checks values ('Anônimo não lê concursos', false);
exception when insufficient_privilege then
  insert into checks values ('Anônimo não lê concursos', true);
end $$;

-- ---------------------------------------------------------------- de volta à A: exclusões em cascata
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000a","role":"authenticated"}', true);

do $$
begin
  update public.topic_reviews set interval_days = 7;
  insert into checks values ('Revisão não é editada (remarca-se o item)', false);
exception when insufficient_privilege then
  insert into checks values ('Revisão não é editada (remarca-se o item)', true);
end $$;

delete from public.contest_topics where id = '00000000-0000-4000-c000-000000000021';
insert into checks select 'Excluir o tópico tira a revisão da agenda',
  not exists (select 1 from public.items where id = '00000000-0000-4000-c000-000000000031');
insert into checks select 'Excluir o tópico mantém as questões, sem tópico',
  (select count(*) = 1 and bool_and(topic_id is null) from public.question_logs);

delete from public.contests where id = '00000000-0000-4000-c000-000000000001';
insert into checks select 'Excluir o concurso leva matérias, tópicos e questões',
  (select count(*) from public.contest_subjects) + (select count(*) from public.contest_topics)
  + (select count(*) from public.question_logs) = 0;

reset role;
select name, ok from checks order by ok, name;

rollback;
