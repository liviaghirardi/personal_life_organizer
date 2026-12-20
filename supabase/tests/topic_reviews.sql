-- Teste da revisão espaçada (set_topic_studied). Transação desfeita no final.
--   npm run db:test-rls

begin;
create temp table checks (name text, ok boolean) on commit drop;
grant all on checks to authenticated;
insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-a000-00000000000a', 'teste-a@lune.invalid', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-a000-00000000000b', 'teste-b@lune.invalid', 'authenticated', 'authenticated');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000a","role":"authenticated"}', true);

insert into public.contests (id, name) values ('00000000-0000-4000-c000-000000000001', 'Prefeitura de Itu');
insert into public.contest_subjects (id, contest_id, name) values ('00000000-0000-4000-c000-000000000011', '00000000-0000-4000-c000-000000000001', 'Português');
insert into public.contest_topics (id, subject_id, title) values ('00000000-0000-4000-c000-000000000021', '00000000-0000-4000-c000-000000000011', 'Crase');

-- B não mexe no tópico da A.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000b","role":"authenticated"}', true);
do $$ begin
  perform public.set_topic_studied('00000000-0000-4000-c000-000000000021', '2027-01-30');
  insert into checks values ('B não marca tópico da A', false);
exception when no_data_found then
  insert into checks values ('B não marca tópico da A', true);
end $$;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000a","role":"authenticated"}', true);
insert into checks select 'tópico da A segue sem estudo', studied_on is null from public.contest_topics;

-- Estudou em 30/01/2027: revisões em 31/01, 06/02 e 01/03 (fevereiro de 28 dias).
select public.set_topic_studied('00000000-0000-4000-c000-000000000021', '2027-01-30');
insert into checks select 'marca o dia do estudo', studied_on = '2027-01-30' from public.contest_topics;
insert into checks
  select 'cria as revisões de 1, 7 e 30 dias nas datas certas',
         array_agg(i.date order by r.interval_days) = array['2027-01-31', '2027-02-06', '2027-03-01']::date[]
    from public.topic_reviews r join public.items i on i.id = r.item_id;
insert into checks
  select 'revisões são tarefas de Estudos com nome claro',
         bool_and(i.kind = 'tarefa' and i.area = 'estudos' and i.notes = 'Português · Prefeitura de Itu')
         and bool_or(i.title = 'Revisar Crase (1 dia)') and bool_or(i.title = 'Revisar Crase (30 dias)')
    from public.items i;

-- Marcar de novo no mesmo dia não duplica.
select public.set_topic_studied('00000000-0000-4000-c000-000000000021', '2027-01-30');
insert into checks select 'marcar de novo não duplica', count(*) = 3 from public.topic_reviews;

-- Faz a revisão de 1 dia e muda o dia do estudo: a feita fica, as outras andam.
insert into public.item_completions (item_id, occurrence_date)
select item_id, '2027-01-31' from public.topic_reviews where interval_days = 1;
select public.set_topic_studied('00000000-0000-4000-c000-000000000021', '2027-02-02');
insert into checks
  select 'mudar o dia remarca só as pendentes, com os mesmos intervalos',
         array_agg(i.date order by r.interval_days) = array['2027-01-31', '2027-02-09', '2027-03-04']::date[]
    from public.topic_reviews r join public.items i on i.id = r.item_id;

-- Desmarcar apaga as pendentes (e os itens da agenda), mas guarda a feita.
select public.set_topic_studied('00000000-0000-4000-c000-000000000021', null);
insert into checks select 'desmarcar tira o estudo', studied_on is null from public.contest_topics;
insert into checks select 'desmarcar guarda só a revisão feita', count(*) = 1 and min(interval_days) = 1 from public.topic_reviews;
insert into checks select 'pendentes saem da agenda', count(*) = 1 from public.items;

-- Marcar de novo recria só as que faltam.
select public.set_topic_studied('00000000-0000-4000-c000-000000000021', '2027-03-10');
insert into checks
  select 'marcar de novo recria só as que faltam',
         array_agg(i.date order by r.interval_days) = array['2027-01-31', '2027-03-17', '2027-04-09']::date[]
    from public.topic_reviews r join public.items i on i.id = r.item_id;

reset role;
select name, ok from checks order by ok, name;
rollback;
