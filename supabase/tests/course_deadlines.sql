-- Teste dos prazos da faculdade (create_course_deadline e course_deadlines).
-- Transação desfeita no final.
--   npm run db:test-rls

begin;
create temp table checks (name text, ok boolean) on commit drop;
grant all on checks to authenticated, anon;
insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-a000-00000000000a', 'teste-a@lune.invalid', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-a000-00000000000b', 'teste-b@lune.invalid', 'authenticated', 'authenticated');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000a","role":"authenticated"}', true);

insert into public.courses (id, name, code) values
  ('00000000-0000-4000-d000-000000000001', 'Frameworks Front-end', 'FF'),
  ('00000000-0000-4000-d000-000000000002', 'Machine Learning', null);

-- Prova com os lembretes padrão (3 dias e 1 dia antes).
select public.create_course_deadline('00000000-0000-4000-d000-000000000001', '  P1 ', '2027-03-10');
insert into checks
  select 'prova vira evento de Estudos com o nome da disciplina',
         i.kind = 'evento' and i.area = 'estudos' and i.title = 'P1 · FF' and i.date = '2027-03-10'
    from public.course_deadlines d join public.items i on i.id = d.item_id where d.kind = 'prova';
insert into checks
  select 'lembretes padrão: 3 dias e 1 dia antes',
         i.reminder_minutes = 4320 and i.extra_reminder_minutes = '{1440}'
    from public.items i where i.title = 'P1 · FF';

-- Trabalho com horário, sem sigla na disciplina e lembretes escolhidos.
select public.create_course_deadline('00000000-0000-4000-d000-000000000002', 'Trabalho final', '2027-04-01',
  'trabalho', '23:59', 'Entregar no Moodle', '{1,7,1,0}');
insert into checks
  select 'trabalho vira tarefa, usa o nome quando não há sigla',
         i.kind = 'tarefa' and i.title = 'Trabalho final · Machine Learning'
         and i.start_time = '23:59' and i.notes = 'Entregar no Moodle'
    from public.items i where i.title like 'Trabalho final%';
insert into checks
  select 'lembretes em ordem, sem repetir',
         i.reminder_minutes = 10080 and i.extra_reminder_minutes = '{1440,0}'
    from public.items i where i.title like 'Trabalho final%';

-- Sem lembretes.
select public.create_course_deadline('00000000-0000-4000-d000-000000000001', 'Seminário', '2027-03-20',
  'outro', null, null, '{}');
insert into checks
  select 'sem lembretes fica sem lembrete',
         i.reminder_minutes is null and i.extra_reminder_minutes is null
    from public.items i where i.title = 'Seminário · FF';

do $$ begin
  perform public.create_course_deadline('00000000-0000-4000-d000-000000000001', 'P2', '2027-05-01', 'prova', null, null, '{40}');
  insert into checks values ('lembrete acima de 30 dias é recusado', false);
exception when invalid_parameter_value then
  insert into checks values ('lembrete acima de 30 dias é recusado', true);
end $$;

do $$ begin
  perform public.create_course_deadline('00000000-0000-4000-d000-000000000001', '   ', '2027-05-01');
  insert into checks values ('prazo sem nome é recusado', false);
exception when null_value_not_allowed then
  insert into checks values ('prazo sem nome é recusado', true);
end $$;

do $$ begin
  update public.items set extra_reminder_minutes = '{-5}' where title = 'P1 · FF';
  insert into checks values ('lembrete adicional negativo é recusado', false);
exception when check_violation then
  insert into checks values ('lembrete adicional negativo é recusado', true);
end $$;

do $$ begin
  update public.course_deadlines set item_id = (select id from public.items where title = 'Seminário · FF')
   where kind = 'prova';
  insert into checks values ('ligação prazo ↔ item não muda', false);
exception when insufficient_privilege then
  insert into checks values ('ligação prazo ↔ item não muda', true);
end $$;

update public.course_deadlines set kind = 'trabalho' where kind = 'outro';
insert into checks select 'tipo do prazo pode ser corrigido', count(*) = 2 from public.course_deadlines where kind = 'trabalho';

-- ---------------------------------------------------------------- usuária B
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000b","role":"authenticated"}', true);

insert into checks select 'B não vê prazos da A', count(*) = 0 from public.course_deadlines;

do $$ begin
  perform public.create_course_deadline('00000000-0000-4000-d000-000000000001', 'Intrusa', '2027-03-10');
  insert into checks values ('B não cria prazo na disciplina da A', false);
exception when no_data_found then
  insert into checks values ('B não cria prazo na disciplina da A', true);
end $$;

do $$ begin
  insert into public.items (id, title, date) values ('00000000-0000-4000-d000-0000000000b1', 'Item da B', '2027-03-10');
  insert into public.course_deadlines (course_id, item_id) values ('00000000-0000-4000-d000-000000000001', '00000000-0000-4000-d000-0000000000b1');
  insert into checks values ('B não liga item à disciplina da A', false);
exception when foreign_key_violation then
  insert into checks values ('B não liga item à disciplina da A', true);
end $$;

-- ---------------------------------------------------------------- anônimo
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
do $$ begin
  perform public.create_course_deadline('00000000-0000-4000-d000-000000000001', 'Anon', '2027-03-10');
  insert into checks values ('anônimo não cria prazo', false);
exception when insufficient_privilege then
  insert into checks values ('anônimo não cria prazo', true);
end $$;

-- ---------------------------------------------------------------- A: exclusões
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000a","role":"authenticated"}', true);

delete from public.items where title = 'P1 · FF';
insert into checks select 'excluir o item na agenda tira o prazo', count(*) = 2 from public.course_deadlines;

delete from public.course_deadlines where kind = 'trabalho'
  and item_id = (select id from public.items where title = 'Seminário · FF');
insert into checks select 'excluir o prazo tira o item da agenda',
  not exists (select 1 from public.items where title = 'Seminário · FF');

delete from public.courses where id = '00000000-0000-4000-d000-000000000002';
insert into checks select 'excluir a disciplina leva prazos e itens',
  (select count(*) from public.course_deadlines) = 0 and (select count(*) from public.items) = 0;

reset role;
select name, ok from checks order by ok, name;
rollback;
