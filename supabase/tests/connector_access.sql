-- Teste do acesso dos conectores (token com client_id): só agenda, caixa de
-- entrada e concursos. Roda tudo numa transação desfeita no final.
--   npm run db:test-rls
-- Cada linha do resultado é uma checagem; todas devem vir com ok = true.

begin;

create temp table checks (name text, ok boolean) on commit drop;
grant all on checks to authenticated;

insert into auth.users (id, email, aud, role)
values
  ('00000000-0000-4000-a000-00000000000a', 'teste-a@lune.invalid', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-a000-00000000000b', 'teste-b@lune.invalid', 'authenticated', 'authenticated');

-- Uma tabela nova sem política para conectores aparece aqui.
insert into checks
select 'Fechada ou prevista: ' || c.relname,
       exists (
         select 1 from pg_policies p
          where p.schemaname = 'public' and p.tablename = c.relname
            and p.permissive = 'RESTRICTIVE' and p.policyname = 'Conectores: sem acesso'
            and p.cmd = 'ALL'
       ) or c.relname in (
         'items', 'item_completions', 'inbox', 'project_tasks',
         'contests', 'contest_subjects', 'contest_topics', 'topic_reviews',
         'contest_days_off', 'schedule_adjustments'
       )
  from pg_class c
 where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'v', 'm');

insert into checks select 'Arquivos fechados', count(*) = 1 from pg_policies
 where schemaname = 'storage' and tablename = 'objects'
   and permissive = 'RESTRICTIVE' and policyname = 'Conectores: sem acesso';

-- ------------------------------------------------------------- a pessoa, no app
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000a","role":"authenticated"}', true);

insert into public.items (id, title, date) values ('00000000-0000-4000-b000-000000000001', 'Tarefa', current_date);
insert into public.journal_entries (title, content_text) values ('Segredo', 'x');
insert into public.transactions (kind, amount, description) values ('saida', 10, 'Mercado');
insert into public.doctors (specialty) values ('Dermatologista');
insert into public.inbox (content) values ('Captura');
create temp table bill on commit drop as
  select * from public.create_recurring_bill('Internet', 99.9, extract(day from current_date)::int, current_date, null, null);
insert into public.projects (id, name) values ('00000000-0000-4000-c000-000000000001', 'Projeto');
create temp table task on commit drop as
  select * from public.create_project_task('00000000-0000-4000-c000-000000000001', 'Na agenda', current_date);
insert into public.project_tasks (project_id, title) values ('00000000-0000-4000-c000-000000000001', 'Só no projeto');

insert into checks select 'O app continua lendo o diário', count(*) = 1 from public.journal_entries;
insert into checks select 'O app continua lendo o financeiro', count(*) = 1 from public.transactions;

-- ----------------------------------------------------------- a pessoa, no conector
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000a","role":"authenticated","client_id":"claude"}', true);

insert into checks select 'Conector vê a agenda', count(*) = 3 from public.items;
insert into checks select 'Conector não vê o diário', count(*) = 0 from public.journal_entries;
insert into checks select 'Conector não vê o financeiro', count(*) = 0 from public.transactions;
insert into checks select 'Conector não vê as contas', count(*) = 0 from public.recurring_bills;
insert into checks select 'Conector não vê médicos', count(*) = 0 from public.doctors;
insert into checks select 'Conector não vê o perfil', count(*) = 0 from public.profiles;
insert into checks select 'Conector não vê projetos', count(*) = 0 from public.projects;
insert into checks select 'Conector só vê a tarefa de projeto da agenda', count(*) = 1 from public.project_tasks;

insert into public.inbox (content) values ('Do Claude');
insert into checks select 'Conector anota', count(*) = 2 from public.inbox;
with d as (delete from public.inbox returning 1)
insert into checks select 'Conector não exclui capturas', count(*) = 0 from d;

with u as (update public.items set title = 'Tarefa nova' where id = '00000000-0000-4000-b000-000000000001' returning 1)
insert into checks select 'Conector edita um item', count(*) = 1 from u;
with u as (update public.items set title = 'x' where id = (select item_id from bill) returning 1)
insert into checks select 'Conector não edita uma conta', count(*) = 0 from u;

insert into public.item_completions (item_id, occurrence_date) values ((select item_id from task), current_date);
insert into checks select 'Concluir na agenda conclui no projeto', bool_and(done_on is not null) from public.project_tasks;

do $$
begin
  insert into public.item_completions (item_id, occurrence_date)
  values ((select item_id from bill), current_date);
  insert into checks values ('Conector não paga uma conta', false);
exception when insufficient_privilege then
  insert into checks values ('Conector não paga uma conta', true);
end $$;

do $$
begin
  insert into public.journal_entries (title) values ('intruso');
  insert into checks values ('Conector não escreve no diário', false);
exception when insufficient_privilege then
  insert into checks values ('Conector não escreve no diário', true);
end $$;

-- ----------------------------------------------------------------------- funções
select set_config('request.path', '/rpc/google_calendar_status', true);
do $$
begin
  perform public.check_connector_request();
  insert into checks values ('Conector não chama outras funções', false);
exception when insufficient_privilege then
  insert into checks values ('Conector não chama outras funções', true);
end $$;
select set_config('request.path', '/rpc/adjust_contest_schedule', true);
select public.check_connector_request();
insert into checks values ('Conector reajusta o cronograma', true);

-- -------------------------------------------------------- outra pessoa, no conector
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000b","role":"authenticated","client_id":"claude"}', true);
insert into checks select 'B não vê a agenda da A', count(*) = 0 from public.items;
insert into checks select 'B não vê as capturas da A', count(*) = 0 from public.inbox;
with u as (update public.items set title = 'invadido' returning 1)
insert into checks select 'B não altera itens da A', count(*) = 0 from u;

select set_config('request.path', '/rpc/google_calendar_status', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000b","role":"authenticated"}', true);
select public.check_connector_request();
insert into checks values ('O app chama qualquer função', true);

reset role;
select * from checks order by ok, name;

rollback;
