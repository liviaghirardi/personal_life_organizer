-- Teste de RLS e integridade da faculdade (disciplinas, notas, caderno,
-- materiais) e do bucket `materials`. Roda numa transação desfeita no final.
--   npm run db:test-rls
-- Cada linha do resultado é uma checagem; todas devem vir com ok = true.

begin;

create temp table checks (name text, ok boolean) on commit drop;
grant all on checks to authenticated, anon;

insert into auth.users (id, email, aud, role)
values
  ('00000000-0000-4000-a000-00000000000a', 'teste-a@lune.invalid', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-a000-00000000000b', 'teste-b@lune.invalid', 'authenticated', 'authenticated');

insert into checks select 'Bucket materials é privado',
  exists (select 1 from storage.buckets where id = 'materials' and not public);

-- ---------------------------------------------------------------- usuária A
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000a","role":"authenticated"}', true);

insert into public.courses (id, name, code)
values ('00000000-0000-4000-d000-000000000001', 'Frameworks Front-end', 'FF');
insert into public.grades (course_id, title, weight, score)
values
  ('00000000-0000-4000-d000-000000000001', 'P1', 2, 7.5),
  ('00000000-0000-4000-d000-000000000001', 'Trabalho', 1, null);
insert into public.notebook_pages (id, course_id, title, content_text, tag)
values ('00000000-0000-4000-d000-000000000021', '00000000-0000-4000-d000-000000000001',
  'Aula 12 · Hooks no React', 'useState guarda um valor que muda com o tempo', 'aula');
insert into public.materials (course_id, kind, title, url)
values ('00000000-0000-4000-d000-000000000001', 'link', 'Documentação do React', 'https://react.dev');
insert into public.materials (course_id, kind, title, storage_path)
values ('00000000-0000-4000-d000-000000000001', 'arquivo', 'Slides',
  '00000000-0000-4000-a000-00000000000a/00000000-0000-4000-d000-000000000001/slides.pdf');
insert into storage.objects (bucket_id, name)
values ('materials', '00000000-0000-4000-a000-00000000000a/00000000-0000-4000-d000-000000000001/slides.pdf');

insert into checks select 'A vê a própria disciplina', count(*) = 1 from public.courses;
insert into checks select 'A vê as próprias notas', count(*) = 2 from public.grades;
insert into checks select 'A vê a própria página', count(*) = 1 from public.notebook_pages;
insert into checks select 'A vê os próprios materiais', count(*) = 2 from public.materials;
insert into checks select 'A vê o próprio arquivo', count(*) = 1 from storage.objects where bucket_id = 'materials';
insert into checks select 'user_id preenchido sozinho', bool_and(user_id = '00000000-0000-4000-a000-00000000000a') from public.grades;
insert into checks select 'Disciplina nasce cursando, com média mínima 6',
  (select status = 'cursando' and passing_grade = 6 from public.courses);
insert into checks select 'Busca encontra a página pelo conteúdo',
  exists (select 1 from public.notebook_pages where search @@ websearch_to_tsquery('portuguese', 'valores'));

do $$
begin
  insert into public.courses (name) values ('  frameworks front-END ');
  insert into checks values ('Disciplina repetida é recusada', false);
exception when unique_violation then
  insert into checks values ('Disciplina repetida é recusada', true);
end $$;

do $$
begin
  insert into public.grades (course_id, title, score) values ('00000000-0000-4000-d000-000000000001', 'P2', 11);
  insert into checks values ('Nota acima de 10 é recusada', false);
exception when check_violation then
  insert into checks values ('Nota acima de 10 é recusada', true);
end $$;

do $$
begin
  insert into public.courses (name, color) values ('Cor errada', 'roxo');
  insert into checks values ('Cor da capa fora do formato é recusada', false);
exception when check_violation then
  insert into checks values ('Cor da capa fora do formato é recusada', true);
end $$;

do $$
begin
  insert into public.materials (course_id, kind, title, url, storage_path)
  values ('00000000-0000-4000-d000-000000000001', 'link', 'Misturado', 'https://a.com',
    '00000000-0000-4000-a000-00000000000a/x.pdf');
  insert into checks values ('Link com arquivo junto é recusado', false);
exception when check_violation then
  insert into checks values ('Link com arquivo junto é recusado', true);
end $$;

do $$
begin
  insert into public.materials (course_id, kind, title, url)
  values ('00000000-0000-4000-d000-000000000001', 'link', 'Perigoso', 'javascript:alert(1)');
  insert into checks values ('Link que não é http(s) é recusado', false);
exception when check_violation then
  insert into checks values ('Link que não é http(s) é recusado', true);
end $$;

do $$
begin
  insert into public.materials (course_id, kind, title, storage_path)
  values ('00000000-0000-4000-d000-000000000001', 'arquivo', 'Na pasta da B',
    '00000000-0000-4000-a000-00000000000b/x.pdf');
  insert into checks values ('Material apontando para a pasta de outra pessoa é recusado', false);
exception when check_violation then
  insert into checks values ('Material apontando para a pasta de outra pessoa é recusado', true);
end $$;

do $$
begin
  insert into storage.objects (bucket_id, name) values ('materials', '00000000-0000-4000-a000-00000000000b/x.pdf');
  insert into checks values ('A não envia arquivo para a pasta da B', false);
exception when insufficient_privilege then
  insert into checks values ('A não envia arquivo para a pasta da B', true);
end $$;

do $$
begin
  update public.materials set storage_path = '00000000-0000-4000-a000-00000000000a/outro.pdf';
  insert into checks values ('Arquivo do material não é trocado', false);
exception when insufficient_privilege then
  insert into checks values ('Arquivo do material não é trocado', true);
end $$;

update public.materials set title = 'Slides da aula 12' where kind = 'arquivo';
insert into checks select 'Título do material pode ser editado',
  exists (select 1 from public.materials where title = 'Slides da aula 12');

-- ---------------------------------------------------------------- usuária B
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000b","role":"authenticated"}', true);

insert into checks select 'B não vê disciplinas da A', count(*) = 0 from public.courses;
insert into checks select 'B não vê notas da A', count(*) = 0 from public.grades;
insert into checks select 'B não vê páginas da A', count(*) = 0 from public.notebook_pages;
insert into checks select 'B não vê materiais da A', count(*) = 0 from public.materials;
insert into checks select 'B não vê arquivos da A', count(*) = 0 from storage.objects where bucket_id = 'materials';

with u as (update public.notebook_pages set title = 'invadido' returning 1)
insert into checks select 'B não altera páginas da A', count(*) = 0 from u;
with d as (delete from public.grades returning 1)
insert into checks select 'B não exclui notas da A', count(*) = 0 from d;

do $$
begin
  insert into public.notebook_pages (course_id, title) values ('00000000-0000-4000-d000-000000000001', 'Intrusa');
  insert into checks values ('B não cria página na disciplina da A', false);
exception when foreign_key_violation then
  insert into checks values ('B não cria página na disciplina da A', true);
end $$;

do $$
begin
  insert into public.courses (name, user_id) values ('Fingindo ser A', '00000000-0000-4000-a000-00000000000a');
  insert into checks values ('B não cria disciplina em nome da A', false);
exception when insufficient_privilege then
  insert into checks values ('B não cria disciplina em nome da A', true);
end $$;

-- ---------------------------------------------------------------- anônimo
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);

do $$
begin
  perform 1 from public.courses;
  insert into checks values ('Anônimo não lê disciplinas', false);
exception when insufficient_privilege then
  insert into checks values ('Anônimo não lê disciplinas', true);
end $$;

insert into checks select 'Anônimo não vê arquivos', count(*) = 0 from storage.objects where bucket_id = 'materials';

-- ---------------------------------------------------------------- de volta à A: exclusão em cascata
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000a","role":"authenticated"}', true);

delete from public.courses where id = '00000000-0000-4000-d000-000000000001';
insert into checks select 'Excluir a disciplina leva notas, páginas e materiais',
  (select count(*) from public.grades) + (select count(*) from public.notebook_pages)
  + (select count(*) from public.materials) = 0;

reset role;
select name, ok from checks order by ok, name;

rollback;
