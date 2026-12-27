-- Teste dos projetos (#62): tarefa e agenda andando juntas, e ordem do quadro.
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

create temp table ids (name text primary key, id uuid) on commit drop;
grant all on ids to authenticated;
create temp view task as
  select t.*, i.date, i.title as item_title, i.kind, i.area,
         (select array_agg(c.occurrence_date) from public.item_completions c where c.item_id = i.id) as feitos
    from public.project_tasks t left join public.items i on i.id = t.item_id;

insert into public.projects (id, name, position) values
  ('00000000-0000-4000-d000-000000000001', 'Um', 0),
  ('00000000-0000-4000-d000-000000000002', 'Dois', 1),
  ('00000000-0000-4000-d000-000000000003', 'Três', 2);

insert into ids select 'com', id from public.create_project_task('00000000-0000-4000-d000-000000000001', ' Ajustar login ', '2027-01-20');
insert into ids select 'sem', id from public.create_project_task('00000000-0000-4000-d000-000000000001', 'Escolher nome');

insert into checks select 'Tarefa com data vira tarefa de projetos na agenda',
  title = 'Ajustar login' and item_title = title and date = '2027-01-20' and kind = 'tarefa' and area = 'projetos'
  from task where id = (select id from ids where name = 'com');
insert into checks select 'Tarefa sem data não vai para a agenda e entra no fim',
  item_id is null and position = 1 from task where id = (select id from ids where name = 'sem');

update public.project_tasks set done_on = '2027-01-18' where id = (select id from ids where name = 'com');
insert into checks select 'Concluir no projeto conclui na agenda',
  feitos = '{2027-01-20}' and done_on = '2027-01-18' from task where id = (select id from ids where name = 'com');

update public.items set date = '2027-01-22', title = 'Ajustar o login' where area = 'projetos';
insert into checks select 'Mudar dia e nome na agenda mantém a tarefa feita',
  feitos = '{2027-01-22}' and done_on = '2027-01-18' and title = 'Ajustar o login'
  from task where id = (select id from ids where name = 'com');

update public.project_tasks set done_on = null where id = (select id from ids where name = 'com');
insert into checks select 'Reabrir no projeto reabre na agenda', feitos is null
  from task where id = (select id from ids where name = 'com');

insert into public.item_completions (item_id, occurrence_date)
select item_id, date from task where id = (select id from ids where name = 'com');
insert into checks select 'Concluir na agenda conclui no projeto', done_on is not null
  from task where id = (select id from ids where name = 'com');
delete from public.item_completions;
insert into checks select 'Reabrir na agenda reabre no projeto', done_on is null
  from task where id = (select id from ids where name = 'com');

update public.items set rrule = 'FREQ=DAILY' where area = 'projetos';
insert into public.item_completions (item_id, occurrence_date)
select item_id, date from task where id = (select id from ids where name = 'com');
insert into checks select 'Um dia de uma repetição não conclui a tarefa', done_on is null
  from task where id = (select id from ids where name = 'com');
update public.project_tasks set done_on = '2027-01-25' where id = (select id from ids where name = 'com');
update public.project_tasks set done_on = null where id = (select id from ids where name = 'com');
insert into checks select 'Reabrir a tarefa não apaga o histórico da repetição', feitos = '{2027-01-22}'
  from task where id = (select id from ids where name = 'com');
update public.items set rrule = null where area = 'projetos';

-- Ganhar data depois de feita, perder a data, excluir o item.
update public.project_tasks set done_on = '2027-01-10' where id = (select id from ids where name = 'sem');
select public.update_project_task((select id from ids where name = 'sem'), 'Escolher o nome', '2027-02-01');
insert into checks select 'Tarefa feita que ganha data chega feita na agenda',
  feitos = '{2027-02-01}' and done_on = '2027-01-10' and item_title = 'Escolher o nome'
  from task where id = (select id from ids where name = 'sem');
select public.update_project_task((select id from ids where name = 'sem'), 'Escolher o nome', null);
insert into checks select 'Tirar a data tira da agenda e a tarefa continua feita',
  item_id is null and done_on = '2027-01-10'
  and not exists (select 1 from public.items where title = 'Escolher o nome')
  from task where id = (select id from ids where name = 'sem');
update public.project_tasks set done_on = '2027-01-26' where id = (select id from ids where name = 'com');
delete from public.items where area = 'projetos';
insert into checks select 'Excluir o item não reabre a tarefa', item_id is null and done_on = '2027-01-26'
  from task where id = (select id from ids where name = 'com');

-- Quadro.
select public.move_project('00000000-0000-4000-d000-000000000003', 'ideia', '2027-01-10', '00000000-0000-4000-d000-000000000001');
insert into checks select 'Soltar antes de outro reordena a coluna',
  array_agg(name order by position) = '{Três,Um,Dois}' from public.projects;
select public.move_project('00000000-0000-4000-d000-000000000001', 'concluido', '2027-01-10');
insert into checks select 'Concluir guarda o dia', completed_on = '2027-01-10' and position = 0
  from public.projects where name = 'Um';
select public.move_project('00000000-0000-4000-d000-000000000001', 'ideia', '2027-01-11');
insert into checks select 'Voltar limpa o dia e entra no fim',
  array_agg(name order by position) = '{Três,Dois,Um}' and count(completed_on) = 0 from public.projects;

-- ---------------------------------------------------------------- usuária B
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000b","role":"authenticated"}', true);

do $$
begin
  perform public.create_project_task('00000000-0000-4000-d000-000000000001', 'x', '2027-01-01');
  insert into checks values ('B não cria tarefa no projeto da A', false);
exception when foreign_key_violation then
  insert into checks values ('B não cria tarefa no projeto da A', true);
end $$;
do $$
begin
  perform public.update_project_task((select id from ids where name = 'com'), 'x');
  insert into checks values ('B não edita tarefa da A', false);
exception when no_data_found then
  insert into checks values ('B não edita tarefa da A', true);
end $$;
do $$
begin
  perform public.move_project('00000000-0000-4000-d000-000000000001', 'pausado', '2027-01-01');
  insert into checks values ('B não move projeto da A', false);
exception when no_data_found then
  insert into checks values ('B não move projeto da A', true);
end $$;

reset role;
set local role anon;
do $$
begin
  perform public.move_project('00000000-0000-4000-d000-000000000001', 'pausado', '2027-01-01');
  insert into checks values ('Anônimo não move projeto', false);
exception when insufficient_privilege then
  insert into checks values ('Anônimo não move projeto', true);
end $$;

reset role;
select name, ok from checks order by ok, name;

rollback;
