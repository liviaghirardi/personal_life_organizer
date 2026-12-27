-- Teste de RLS e integridade de projetos, livros, metas e diário (#61).
-- Roda numa transação desfeita no final.
--   npm run db:test-rls
-- Cada linha do resultado é uma checagem; todas devem vir com ok = true.

begin;

create temp table checks (name text, ok boolean) on commit drop;
grant all on checks to authenticated, anon;

-- Roda um comando que o banco deve recusar com o código esperado.
create function pg_temp.refuses(p_name text, p_state text, p_sql text)
returns void language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    insert into checks values (p_name, sqlstate = p_state);
    return;
  end;
  insert into checks values (p_name, false);
end $$;

insert into auth.users (id, email, aud, role)
values
  ('00000000-0000-4000-a000-00000000000a', 'teste-a@lune.invalid', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-a000-00000000000b', 'teste-b@lune.invalid', 'authenticated', 'authenticated');

insert into checks
select 'RLS ligada em ' || t, (select relrowsecurity from pg_class where oid = ('public.' || t)::regclass)
  from unnest(array['projects', 'project_tasks', 'books', 'reading_logs', 'goals', 'goal_checkins', 'journal_entries']) t;

-- ---------------------------------------------------------------- usuária A
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000a","role":"authenticated"}', true);

insert into public.items (id, kind, area, title, date) values
  ('00000000-0000-4000-e000-000000000001', 'tarefa', 'projetos', 'Ajustar login', '2027-01-20'),
  ('00000000-0000-4000-e000-000000000002', 'tarefa', 'projetos', 'Publicar', '2027-01-25'),
  ('00000000-0000-4000-e000-000000000003', 'habito', 'saude', 'Skincare', '2027-01-01');
insert into public.financial_goals (id, name, target_amount)
values ('00000000-0000-4000-e000-000000000004', 'Reserva de emergência', 4000);

insert into public.projects (id, name, tags)
values ('00000000-0000-4000-d000-000000000001', 'LUNÉ', '{dev,design}');
insert into public.project_tasks (id, project_id, title, item_id) values
  ('00000000-0000-4000-d000-000000000011', '00000000-0000-4000-d000-000000000001', 'Ajustar login', '00000000-0000-4000-e000-000000000001'),
  ('00000000-0000-4000-d000-000000000012', '00000000-0000-4000-d000-000000000001', 'Publicar', '00000000-0000-4000-e000-000000000002'),
  ('00000000-0000-4000-d000-000000000013', '00000000-0000-4000-d000-000000000001', 'Sem data', null);
insert into public.books (id, title, status, total_pages, started_on)
values ('00000000-0000-4000-d000-000000000002', 'Dom Casmurro', 'lendo', 256, '2027-01-02');
insert into public.reading_logs (book_id, page, percent, note) values
  ('00000000-0000-4000-d000-000000000002', 142, null, null),
  ('00000000-0000-4000-d000-000000000002', null, 55.5, 'Olhos de ressaca'),
  ('00000000-0000-4000-d000-000000000002', null, null, 'Só uma anotação');
insert into public.goals (id, title, period, period_start, target_value, unit, source)
values ('00000000-0000-4000-d000-000000000003', 'Ler 12 livros', 'ano', '2027-01-01', 12, 'livros', 'leitura');
insert into public.goals (id, title, period, period_start, parent_id)
values ('00000000-0000-4000-d000-000000000004', 'Ler um livro', 'mes', '2027-03-01', '00000000-0000-4000-d000-000000000003');
insert into public.goals (id, title, period, period_start, source, habit_item_id)
values ('00000000-0000-4000-d000-000000000005', 'Skincare', 'mes', '2027-01-01', 'habito', '00000000-0000-4000-e000-000000000003');
insert into public.goals (id, title, period, period_start, source, financial_goal_id)
values ('00000000-0000-4000-d000-000000000006', 'Reserva', 'ano', '2027-01-01', 'financeiro', '00000000-0000-4000-e000-000000000004');
insert into public.goal_checkins (goal_id, value) values ('00000000-0000-4000-d000-000000000003', 3);
insert into public.journal_entries (entry_date, title, content_text, is_important) values
  ('2027-01-05', 'Primeiro aporte', 'Fiz a aplicação no Tesouro', true),
  ('2027-01-05', '', 'Outro registro no mesmo dia', false);

insert into checks select 'user_id preenchido sozinho',
  (select user_id from public.projects) = '00000000-0000-4000-a000-00000000000a';
insert into checks select 'Projeto nasce como ideia', (select status = 'ideia' from public.projects);
insert into checks select 'Dia aceita vários registros no diário', count(*) = 2 from public.journal_entries;
insert into checks select 'Busca do diário ignora acentos', count(*) = 1 from public.journal_entries
  where search @@ to_tsquery('public.pt_sem_acento', 'aplicacao');

select pg_temp.refuses('Projeto não concluído não tem data de conclusão', '23514',
  $$update public.projects set completed_on = '2027-01-01'$$);
select pg_temp.refuses('Marcador vazio é recusado', '23514',
  $$update public.projects set tags = '{dev,""}'$$);
select pg_temp.refuses('Um item da agenda é de uma tarefa só', '23505',
  $$insert into public.project_tasks (project_id, title, item_id) values ('00000000-0000-4000-d000-000000000001', 'x', '00000000-0000-4000-e000-000000000001')$$);
select pg_temp.refuses('Página e porcentagem juntas são recusadas', '23514',
  $$insert into public.reading_logs (book_id, page, percent) values ('00000000-0000-4000-d000-000000000002', 10, 5)$$);
select pg_temp.refuses('Registro de leitura vazio é recusado', '23514',
  $$insert into public.reading_logs (book_id) values ('00000000-0000-4000-d000-000000000002')$$);
select pg_temp.refuses('Nota do livro vai até 5', '23514', $$update public.books set rating = 6$$);
select pg_temp.refuses('Livro não termina antes de começar', '23514',
  $$update public.books set status = 'lido', finished_on = '2027-01-01'$$);
select pg_temp.refuses('Livro que não foi lido não tem data de término', '23514',
  $$update public.books set finished_on = '2027-02-01'$$);
select pg_temp.refuses('Meta do ano começa em 1º de janeiro', '23514',
  $$insert into public.goals (title, period, period_start) values ('x', 'ano', '2027-02-01')$$);
select pg_temp.refuses('Meta do mês começa no dia 1', '23514',
  $$insert into public.goals (title, period, period_start) values ('x', 'mes', '2027-02-02')$$);
select pg_temp.refuses('Meta do mês não entra em meta de outro ano', '23514',
  $$insert into public.goals (title, period, period_start, parent_id) values ('x', 'mes', '2028-01-01', '00000000-0000-4000-d000-000000000003')$$);
select pg_temp.refuses('Meta do mês não entra em outra meta do mês', '23514',
  $$insert into public.goals (title, period, period_start, parent_id) values ('x', 'mes', '2027-01-01', '00000000-0000-4000-d000-000000000005')$$);
select pg_temp.refuses('Meta com metas do mês não muda de ano', '23514',
  $$update public.goals set period_start = '2028-01-01' where id = '00000000-0000-4000-d000-000000000003'$$);
select pg_temp.refuses('Hábito só em meta com origem hábito', '23514',
  $$update public.goals set source = 'manual' where id = '00000000-0000-4000-d000-000000000005'$$);
select pg_temp.refuses('Check-in vazio é recusado', '23514',
  $$insert into public.goal_checkins (goal_id) values ('00000000-0000-4000-d000-000000000003')$$);

-- ---------------------------------------------------------------- usuária B
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000b","role":"authenticated"}', true);

do $$
declare t text; n integer;
begin
  foreach t in array array['projects', 'project_tasks', 'books', 'reading_logs', 'goals', 'goal_checkins', 'journal_entries'] loop
    execute format('select count(*) from public.%I', t) into n;
    insert into checks values ('B não lê ' || t || ' da A', n = 0);
    execute format('update public.%I set created_at = now()', t);
    get diagnostics n = row_count;
    insert into checks values ('B não altera ' || t || ' da A', n = 0);
    execute format('delete from public.%I', t);
    get diagnostics n = row_count;
    insert into checks values ('B não exclui ' || t || ' da A', n = 0);
  end loop;
end $$;

insert into public.projects (id, name) values ('00000000-0000-4000-d000-0000000000b1', 'Da B');
insert into public.goals (title, period, period_start) values ('Da B', 'mes', '2027-01-01');

select pg_temp.refuses('B não cria projeto em nome da A', '42501',
  $$insert into public.projects (name, user_id) values ('x', '00000000-0000-4000-a000-00000000000a')$$);
select pg_temp.refuses('B não cria livro em nome da A', '42501',
  $$insert into public.books (title, user_id) values ('x', '00000000-0000-4000-a000-00000000000a')$$);
select pg_temp.refuses('B não cria meta em nome da A', '42501',
  $$insert into public.goals (title, period, period_start, user_id) values ('x', 'ano', '2027-01-01', '00000000-0000-4000-a000-00000000000a')$$);
select pg_temp.refuses('B não escreve no diário da A', '42501',
  $$insert into public.journal_entries (user_id) values ('00000000-0000-4000-a000-00000000000a')$$);
select pg_temp.refuses('B não cria tarefa no projeto da A', '23503',
  $$insert into public.project_tasks (project_id, title) values ('00000000-0000-4000-d000-000000000001', 'x')$$);
select pg_temp.refuses('B não liga a tarefa a um item da A', '23503',
  $$insert into public.project_tasks (project_id, title, item_id) values ('00000000-0000-4000-d000-0000000000b1', 'x', '00000000-0000-4000-e000-000000000003')$$);
select pg_temp.refuses('B não registra leitura no livro da A', '23503',
  $$insert into public.reading_logs (book_id, page) values ('00000000-0000-4000-d000-000000000002', 1)$$);
select pg_temp.refuses('B não faz check-in na meta da A', '23503',
  $$insert into public.goal_checkins (goal_id, value) values ('00000000-0000-4000-d000-000000000003', 1)$$);
select pg_temp.refuses('B não usa a meta da A como meta do ano', '23514',
  $$update public.goals set parent_id = '00000000-0000-4000-d000-000000000003'$$);
select pg_temp.refuses('B não liga a meta ao hábito da A', '23503',
  $$update public.goals set source = 'habito', habit_item_id = '00000000-0000-4000-e000-000000000003'$$);
select pg_temp.refuses('B não liga a meta à meta financeira da A', '23503',
  $$update public.goals set source = 'financeiro', financial_goal_id = '00000000-0000-4000-e000-000000000004'$$);

-- ---------------------------------------------------------------- anônimo
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);

do $$
declare t text;
begin
  foreach t in array array['projects', 'project_tasks', 'books', 'reading_logs', 'goals', 'goal_checkins', 'journal_entries'] loop
    perform pg_temp.refuses('Anônimo não lê ' || t, '42501', format('select 1 from public.%I', t));
  end loop;
end $$;

-- ---------------------------------------------------------------- de volta à A: exclusões
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000a","role":"authenticated"}', true);

delete from public.items where id = '00000000-0000-4000-e000-000000000001';
insert into checks select 'Excluir o item mantém a tarefa, sem data', item_id is null
  from public.project_tasks where id = '00000000-0000-4000-d000-000000000011';
delete from public.projects;
insert into checks select 'Excluir o projeto leva as tarefas e os itens delas',
  not exists (select 1 from public.project_tasks)
  and not exists (select 1 from public.items where id = '00000000-0000-4000-e000-000000000002')
  and exists (select 1 from public.items where id = '00000000-0000-4000-e000-000000000003');
delete from public.items where id = '00000000-0000-4000-e000-000000000003';
delete from public.financial_goals;
insert into checks select 'Excluir hábito e meta financeira mantém as metas', count(*) = 2
  from public.goals where source in ('habito', 'financeiro') and habit_item_id is null and financial_goal_id is null;
delete from public.goals where id = '00000000-0000-4000-d000-000000000003';
insert into checks select 'Excluir a meta do ano mantém a do mês e leva os check-ins',
  (select parent_id is null from public.goals where id = '00000000-0000-4000-d000-000000000004')
  and not exists (select 1 from public.goal_checkins);
delete from public.books;
insert into checks select 'Excluir o livro leva as leituras', count(*) = 0 from public.reading_logs;

reset role;
select name, ok from checks order by ok, name;

rollback;
