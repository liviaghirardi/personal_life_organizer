-- Página Cronograma (#155): marcar, mudar ou tirar o dia de estudo de um tópico.
--
--   plan_topic(tópico, dia)   cria a tarefa "Estudar <tópico>" na agenda, ou muda o dia dela
--   plan_topic(tópico, null)  tira do cronograma
--
-- Tópico já estudado não muda: a tarefa concluída é histórico.

create function public.plan_topic(p_topic_id uuid, p_date date)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_topic record;
  v_item_id uuid;
begin
  select t.title, t.studied_on, t.study_item_id, s.name as subject_name, c.name as contest_name
    into v_topic
    from public.contest_topics t
    join public.contest_subjects s on s.id = t.subject_id
    join public.contests c on c.id = s.contest_id
   where t.id = p_topic_id
     for update of t;
  if not found then
    raise exception 'Tópico não encontrado' using errcode = 'P0002';
  end if;
  if v_topic.studied_on is not null then
    raise exception 'Este tópico já foi estudado' using errcode = '22023';
  end if;

  if p_date is null then
    delete from public.items where id = v_topic.study_item_id;
  elsif v_topic.study_item_id is not null then
    update public.items set date = p_date, archived_at = null where id = v_topic.study_item_id;
  else
    insert into public.items (kind, area, title, notes, date)
    values ('tarefa', 'estudos', left('Estudar ' || v_topic.title, 300),
            v_topic.subject_name || ' · ' || v_topic.contest_name, p_date)
    returning id into v_item_id;
    update public.contest_topics set study_item_id = v_item_id where id = p_topic_id;
  end if;
end;
$$;

revoke execute on function public.plan_topic from public, anon;
grant execute on function public.plan_topic to authenticated;

comment on function public.plan_topic is
  'Marca, muda ou tira (null) o dia de estudo de um tópico, com a tarefa na agenda.';
