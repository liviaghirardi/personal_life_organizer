-- Teste da busca no caderno (search_notebook). Transação desfeita no final.
--   npm run db:test-rls

begin;
create temp table checks (name text, ok boolean) on commit drop;
grant all on checks to authenticated, anon;
insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-a000-00000000000a', 'teste-a@lune.invalid', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-a000-00000000000b', 'teste-b@lune.invalid', 'authenticated', 'authenticated');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000a","role":"authenticated"}', true);

insert into public.courses (id, name, code, color) values
  ('00000000-0000-4000-d000-000000000001', 'Programação Orientada a Objetos', 'POO', '#CBD9CD'),
  ('00000000-0000-4000-d000-000000000002', 'Frameworks Front-end', 'FF', '#E9DDF0'),
  ('00000000-0000-4000-d000-000000000003', 'Disciplina antiga', null, '#E9DDF0');
update public.courses set archived_at = now() where id = '00000000-0000-4000-d000-000000000003';

insert into public.notebook_pages (id, course_id, title, content_text, tag, updated_at) values
  ('00000000-0000-4000-e000-000000000001', '00000000-0000-4000-d000-000000000001',
   'Herança e polimorfismo', 'A programação orientada a objetos usa classes. Herança reaproveita código.', 'aula', now() - interval '2 days'),
  ('00000000-0000-4000-e000-000000000002', '00000000-0000-4000-d000-000000000002',
   'Aula 12 · Hooks no React', 'useState guarda um valor que muda com o tempo. Cai na prova!', 'aula', now() - interval '1 day'),
  ('00000000-0000-4000-e000-000000000003', '00000000-0000-4000-d000-000000000002',
   'Resumo para a prova', 'Props versus state. Revisar useEffect.', 'resumo', now()),
  ('00000000-0000-4000-e000-000000000004', '00000000-0000-4000-d000-000000000003',
   'Página arquivada', 'useState em disciplina arquivada', 'aula', now());

insert into checks select 'acha sem acento o que foi escrito com acento',
  exists (select 1 from public.search_notebook('programacao') where title = 'Herança e polimorfismo');
insert into checks select 'acha pelo começo da palavra',
  exists (select 1 from public.search_notebook('polimorf') where title = 'Herança e polimorfismo');
insert into checks select 'não liga para maiúsculas',
  (select count(*) = 1 from public.search_notebook('USESTATE'));
insert into checks select 'todas as palavras precisam aparecer',
  (select count(*) = 1 from public.search_notebook('prova usestate'));
insert into checks select 'acha pelo título também',
  exists (select 1 from public.search_notebook('heranca') where title = 'Herança e polimorfismo');
insert into checks select 'trecho marca o termo achado',
  (select snippet like '%⟦useState⟧%' from public.search_notebook('usestate'));
insert into checks select 'traz o nome, a sigla e a cor da disciplina',
  (select course_name = 'Frameworks Front-end' and course_code = 'FF' and course_color = '#E9DDF0'
     from public.search_notebook('usestate'));
insert into checks select 'disciplina arquivada fica de fora',
  not exists (select 1 from public.search_notebook('arquivada'));
insert into checks select 'filtra por etiqueta junto com o texto',
  (select array_agg(title) = '{"Resumo para a prova"}' from public.search_notebook('prova', 'resumo'));
insert into checks select 'só a etiqueta lista as páginas dela, da mais recente',
  (select array_agg(title order by ord) = '{"Aula 12 · Hooks no React","Herança e polimorfismo"}'
     from (select title, row_number() over () as ord from public.search_notebook('', 'aula')) s);
insert into checks select 'sem texto e sem etiqueta não devolve nada',
  not exists (select 1 from public.search_notebook(''));
insert into checks select 'só palavras vazias é como não digitar',
  not exists (select 1 from public.search_notebook('de a o'));
do $$ begin
  perform * from public.search_notebook('use&state | !(prova:* <-> ''');
  insert into checks values ('símbolos de busca não quebram (viram texto)', true);
exception when others then
  insert into checks values ('símbolos de busca não quebram (viram texto)', false);
end $$;
insert into checks select 'aspas e operadores viram texto comum',
  not exists (select 1 from public.search_notebook($q$') or true --$q$));
insert into checks select 'o limite vale',
  (select count(*) = 1 from public.search_notebook('', 'aula', 1));

-- ---------------------------------------------------------------- usuária B
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000b","role":"authenticated"}', true);
insert into checks select 'B não acha as páginas da A',
  not exists (select 1 from public.search_notebook('usestate'))
  and not exists (select 1 from public.search_notebook('', 'aula'));

-- ---------------------------------------------------------------- anônimo
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
do $$ begin
  perform public.search_notebook('usestate');
  insert into checks values ('anônimo não busca', false);
exception when insufficient_privilege then
  insert into checks values ('anônimo não busca', true);
end $$;

reset role;
select name, ok from checks order by ok, name;
rollback;
