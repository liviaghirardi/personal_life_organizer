-- Teste de plan_topic: marcar, mudar e tirar o dia de estudo. Transação desfeita no final.
--   npm run db:test-rls
begin;
create temp table checks (name text, ok boolean) on commit drop;
grant all on checks to authenticated, anon;
insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-a000-00000000000a', 'teste-a@lune.invalid', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-a000-00000000000b', 'teste-b@lune.invalid', 'authenticated', 'authenticated');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000a","role":"authenticated"}', true);
insert into public.contests (id, name) values ('00000000-0000-4000-c000-000000000001', 'Prefeitura');
insert into public.contest_subjects (id, contest_id, name) values
  ('00000000-0000-4000-c000-000000000011', '00000000-0000-4000-c000-000000000001', 'Português');
insert into public.contest_topics (id, subject_id, title) values
  ('00000000-0000-4000-c000-000000000021', '00000000-0000-4000-c000-000000000011', 'Crase');

select public.plan_topic('00000000-0000-4000-c000-000000000021', '2027-02-01');
insert into checks select 'cria a tarefa na agenda e liga ao tópico',
  (select i.title = 'Estudar Crase' and i.date = '2027-02-01' and i.area = 'estudos'
      and i.notes = 'Português · Prefeitura'
     from public.contest_topics t join public.items i on i.id = t.study_item_id);

select public.plan_topic('00000000-0000-4000-c000-000000000021', '2027-02-03');
insert into checks select 'mudar o dia usa a mesma tarefa',
  (select count(*) = 1 and min(date) = '2027-02-03' from public.items);

select public.plan_topic('00000000-0000-4000-c000-000000000021', null);
insert into checks select 'tirar do cronograma apaga só a tarefa',
  (select count(*) = 0 from public.items)
  and (select count(*) = 1 and bool_and(study_item_id is null) from public.contest_topics);
select public.plan_topic('00000000-0000-4000-c000-000000000021', null);
insert into checks select 'tirar de novo não faz nada', (select count(*) = 0 from public.items);

select public.plan_topic('00000000-0000-4000-c000-000000000021', '2027-02-01');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000b","role":"authenticated"}', true);
do $$ begin
  perform public.plan_topic('00000000-0000-4000-c000-000000000021', '2027-03-01');
  insert into checks values ('B não mexe no tópico de A', false);
exception when no_data_found then
  insert into checks values ('B não mexe no tópico de A', true);
end $$;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000a","role":"authenticated"}', true);
select public.set_topic_studied('00000000-0000-4000-c000-000000000021', '2027-02-01');
do $$ begin
  perform public.plan_topic('00000000-0000-4000-c000-000000000021', '2027-03-01');
  insert into checks values ('tópico estudado não muda de dia', false);
exception when invalid_parameter_value then
  insert into checks values ('tópico estudado não muda de dia', true);
end $$;

reset role;
set local role anon;
do $$ begin
  perform public.plan_topic('00000000-0000-4000-c000-000000000021', '2027-03-01');
  insert into checks values ('anônimo não chama a função', false);
exception when insufficient_privilege then
  insert into checks values ('anônimo não chama a função', true);
end $$;

reset role;
select name, ok from checks order by ok, name;
rollback;
