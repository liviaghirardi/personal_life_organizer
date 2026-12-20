-- Teste do reajuste do cronograma (adjust_contest_schedule, undo_schedule_adjustment)
-- e da ligação "Estudar <tópico>" ↔ tópico estudado. Transação desfeita no final.
--   npm run db:test-rls
--
-- Semana de 01/02/2027 (segunda). Plano: seg 2 h, ter 1 h, qua 0, qui 2 h, sex 1 h;
-- 1 h por tópico; quinta 04/02 é dia sem estudo; prova no sábado 06/02.
-- Vagas: seg 2, ter 1, sex 1 = 4 tópicos.

begin;
create temp table checks (name text, ok boolean) on commit drop;
grant all on checks to authenticated;
insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-a000-00000000000a', 'teste-a@lune.invalid', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-a000-00000000000b', 'teste-b@lune.invalid', 'authenticated', 'authenticated');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000a","role":"authenticated"}', true);

insert into public.contests (id, name, exam_date, study_minutes, topic_minutes)
values ('00000000-0000-4000-c000-000000000001', 'Prefeitura de Itu', '2027-02-06', '{120,60,0,120,60,0,0}', 60);
insert into public.contest_subjects (id, contest_id, name, position) values
  ('00000000-0000-4000-c000-000000000011', '00000000-0000-4000-c000-000000000001', 'Português', 0),
  ('00000000-0000-4000-c000-000000000012', '00000000-0000-4000-c000-000000000001', 'Matemática', 1);
insert into public.contest_topics (id, subject_id, title, position) values
  ('00000000-0000-4000-c000-000000000021', '00000000-0000-4000-c000-000000000011', 'Crase', 0),
  ('00000000-0000-4000-c000-000000000022', '00000000-0000-4000-c000-000000000011', 'Concordância', 1),
  ('00000000-0000-4000-c000-000000000023', '00000000-0000-4000-c000-000000000011', 'Regência', 2),
  ('00000000-0000-4000-c000-000000000031', '00000000-0000-4000-c000-000000000012', 'Frações', 0),
  ('00000000-0000-4000-c000-000000000032', '00000000-0000-4000-c000-000000000012', 'Porcentagem', 1);
insert into public.contest_days_off (contest_id, day) values ('00000000-0000-4000-c000-000000000001', '2027-02-04');

do $$ begin
  update public.contests set study_minutes = '{60,60}' where id = '00000000-0000-4000-c000-000000000001';
  insert into checks values ('plano precisa dos 7 dias', false);
exception when check_violation then
  insert into checks values ('plano precisa dos 7 dias', true);
end $$;

-- B não vê nem reajusta o concurso da A.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000b","role":"authenticated"}', true);
insert into checks select 'B não vê os dias sem estudo da A', count(*) = 0 from public.contest_days_off;
do $$ begin
  perform public.adjust_contest_schedule('00000000-0000-4000-c000-000000000001', 'redistribuir', true, '2027-02-01');
  insert into checks values ('B não reajusta o concurso da A', false);
exception when no_data_found then
  insert into checks values ('B não reajusta o concurso da A', true);
end $$;
do $$ begin
  insert into public.contest_days_off (contest_id, day, user_id)
  values ('00000000-0000-4000-c000-000000000001', '2027-02-10', '00000000-0000-4000-a000-00000000000b');
  insert into checks values ('B não marca dia sem estudo no concurso da A', false);
exception when foreign_key_violation then
  insert into checks values ('B não marca dia sem estudo no concurso da A', true);
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000a","role":"authenticated"}', true);

-- Prévia: não muda nada.
create temp table r (k text, v jsonb) on commit drop;
grant all on r to authenticated;
insert into r select 'previa', public.adjust_contest_schedule('00000000-0000-4000-c000-000000000001', 'redistribuir', false, '2027-02-01');
insert into checks select 'prévia mostra 4 tópicos e o que não coube',
  jsonb_array_length(v -> 'changes') = 4 and v -> 'unplaced' = '["Regência"]' and v ->> 'applied' = 'false'
  from r where k = 'previa';
insert into checks select 'prévia não cria nada', count(*) = 0 from public.items;
insert into checks select 'prévia não registra reajuste', count(*) = 0 from public.schedule_adjustments;

-- Aplicar: alterna as matérias, respeita as horas e pula quarta e o dia sem estudo.
insert into r select 'redistribuir', public.adjust_contest_schedule('00000000-0000-4000-c000-000000000001', 'redistribuir', true, '2027-02-01');
insert into checks
  select 'redistribui alternando matérias dentro das horas de cada dia',
         jsonb_object_agg(i.title, i.date) = '{"Estudar Crase":"2027-02-01","Estudar Frações":"2027-02-01","Estudar Concordância":"2027-02-02","Estudar Porcentagem":"2027-02-05"}'
    from public.items i;
insert into checks
  select 'tarefas de estudo ligadas aos tópicos',
         count(*) filter (where study_item_id is not null) = 4
         and bool_and(study_item_id is null) filter (where title = 'Regência')
    from public.contest_topics;
insert into checks select 'estudo é tarefa de Estudos com matéria e concurso',
  bool_and(kind = 'tarefa' and area = 'estudos') and bool_or(notes = 'Português · Prefeitura de Itu')
  from public.items;

-- Concluir "Estudar Crase" na agenda marca o tópico e cria as revisões.
insert into public.item_completions (item_id, occurrence_date)
select study_item_id, '2027-02-01' from public.contest_topics where title = 'Crase';
insert into checks select 'concluir o estudo marca o tópico', studied_on = '2027-02-01' from public.contest_topics where title = 'Crase';
insert into checks select 'concluir o estudo cria as 3 revisões', count(*) = 3 from public.topic_reviews;

-- Empurrar 3 dias a partir de 02/02: o concluído e o que é antes ficam.
do $$ begin
  perform public.adjust_contest_schedule('00000000-0000-4000-c000-000000000001', 'empurrar', true, '2027-02-02', 0);
  insert into checks values ('empurrar 0 dias é recusado', false);
exception when invalid_parameter_value then
  insert into checks values ('empurrar 0 dias é recusado', true);
end $$;
insert into r select 'empurrar', public.adjust_contest_schedule('00000000-0000-4000-c000-000000000001', 'empurrar', true, '2027-02-02', 3);
insert into checks
  select 'empurrar move estudos e revisões pendentes a partir da data',
         jsonb_object_agg(i.title, i.date) = '{"Estudar Crase":"2027-02-01","Estudar Frações":"2027-02-01","Estudar Concordância":"2027-02-05","Estudar Porcentagem":"2027-02-08","Revisar Crase (1 dia)":"2027-02-05","Revisar Crase (7 dias)":"2027-02-11","Revisar Crase (30 dias)":"2027-03-06"}'
    from public.items i;
insert into checks
  select 'revisões nunca ficam antes do intervalo',
         bool_and(i.date >= t.studied_on + r.interval_days)
    from public.topic_reviews r join public.items i on i.id = r.item_id join public.contest_topics t on t.id = r.topic_id;

-- Só dá para desfazer o último.
do $$ begin
  perform public.undo_schedule_adjustment((select (v ->> 'adjustment_id')::uuid from r where k = 'redistribuir'));
  insert into checks values ('só desfaz o último reajuste', false);
exception when raise_exception then
  insert into checks values ('só desfaz o último reajuste', true);
end $$;

select public.undo_schedule_adjustment((select (v ->> 'adjustment_id')::uuid from r where k = 'empurrar'));
insert into checks
  select 'desfazer volta as datas',
         jsonb_object_agg(i.title, i.date) = '{"Estudar Crase":"2027-02-01","Estudar Frações":"2027-02-01","Estudar Concordância":"2027-02-02","Estudar Porcentagem":"2027-02-05","Revisar Crase (1 dia)":"2027-02-02","Revisar Crase (7 dias)":"2027-02-08","Revisar Crase (30 dias)":"2027-03-03"}'
    from public.items i;

-- Pular terça 02/02: estudo vai para o próximo dia com horas (sexta), revisão para quarta.
insert into r select 'pular', public.adjust_contest_schedule('00000000-0000-4000-c000-000000000001', 'pular', true, null, null, '{2027-02-02}');
insert into checks
  select 'pular leva o estudo ao próximo dia livre com horas e a revisão ao dia seguinte',
         bool_and(case i.title when 'Estudar Concordância' then i.date = '2027-02-05'
                               when 'Revisar Crase (1 dia)' then i.date = '2027-02-03' else true end)
    from public.items i;
insert into checks select 'pular guarda o dia sem estudo',
  array_agg(day order by day) = '{2027-02-02,2027-02-04}' from public.contest_days_off;
select public.undo_schedule_adjustment((select (v ->> 'adjustment_id')::uuid from r where k = 'pular'));
insert into checks select 'desfazer o pular devolve o dia', array_agg(day) = '{2027-02-04}' from public.contest_days_off;
insert into checks select 'desfazer o pular volta a data do estudo', date = '2027-02-02' from public.items where title = 'Estudar Concordância';

-- Desmarcar o estudo na agenda desmarca o tópico e tira as revisões pendentes.
delete from public.item_completions
 where item_id = (select study_item_id from public.contest_topics where title = 'Crase');
insert into checks select 'desmarcar o estudo desmarca o tópico', studied_on is null from public.contest_topics where title = 'Crase';
insert into checks select 'desmarcar tira as revisões pendentes', count(*) = 0 from public.topic_reviews;

-- Excluir a tarefa de estudo não desmarca o tópico.
insert into public.item_completions (item_id, occurrence_date)
select study_item_id, '2027-02-01' from public.contest_topics where title = 'Frações';
delete from public.items where id = (select study_item_id from public.contest_topics where title = 'Frações');
insert into checks select 'excluir a tarefa não desmarca o tópico',
  studied_on = '2027-02-01' and study_item_id is null from public.contest_topics where title = 'Frações';

-- Excluir o tópico tira a tarefa de estudo.
delete from public.contest_topics where title = 'Concordância';
insert into checks select 'excluir o tópico tira a tarefa', count(*) = 0 from public.items where title = 'Estudar Concordância';

-- Marcar como estudado na tela do concurso conclui a tarefa de estudo.
select public.set_topic_studied('00000000-0000-4000-c000-000000000032', '2027-02-03');
insert into checks
  select 'marcar estudado leva a tarefa ao dia e conclui',
         i.date = '2027-02-03' and exists (select 1 from public.item_completions c where c.item_id = i.id and c.occurrence_date = '2027-02-03')
    from public.items i where i.title = 'Estudar Porcentagem';

-- Desfazer a redistribuição apaga só as tarefas criadas ainda pendentes.
select public.undo_schedule_adjustment((select (v ->> 'adjustment_id')::uuid from r where k = 'redistribuir'));
insert into checks select 'desfazer apaga as tarefas criadas pendentes', count(*) = 0 from public.items where title = 'Estudar Crase';
insert into checks select 'desfazer guarda a tarefa concluída', count(*) = 1 from public.items where title = 'Estudar Porcentagem';
insert into checks select 'reajuste fica marcado como desfeito', bool_and(undone_at is not null) from public.schedule_adjustments;

-- Redistribuir sem data da prova é recusado.
update public.contests set exam_date = null;
do $$ begin
  perform public.adjust_contest_schedule('00000000-0000-4000-c000-000000000001', 'redistribuir');
  insert into checks values ('redistribuir pede a data da prova', false);
exception when invalid_parameter_value then
  insert into checks values ('redistribuir pede a data da prova', true);
end $$;

-- B não vê os reajustes da A.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000b","role":"authenticated"}', true);
insert into checks select 'B não vê os reajustes da A', count(*) = 0 from public.schedule_adjustments;

reset role;
select name, ok from checks order by ok, name;
rollback;
