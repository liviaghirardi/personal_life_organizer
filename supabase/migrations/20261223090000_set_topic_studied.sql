-- Revisão espaçada: marcar um tópico como estudado cria as revisões de
-- 1, 7 e 30 dias como itens da agenda, numa transação só.
--
--   set_topic_studied(tópico, dia)   marca (ou muda o dia do estudo)
--   set_topic_studied(tópico, null)  desmarca
--
-- Regras:
-- * Revisão já feita nunca muda de data nem é apagada (é histórico).
-- * Mudar o dia do estudo remarca as revisões pendentes, mantendo os intervalos.
-- * Desmarcar apaga só as revisões pendentes (o gatilho tira o item da agenda).
-- security invoker: roda como a usuária, então o RLS vale em tudo.

create function public.review_is_done(p_item_id uuid)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select exists (select 1 from public.item_completions c where c.item_id = p_item_id);
$$;

create function public.set_topic_studied(p_topic_id uuid, p_studied_on date)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_topic record;
  v_interval smallint;
  v_review public.topic_reviews;
  v_item_id uuid;
begin
  select t.id, t.title, s.name as subject_name, c.name as contest_name
    into v_topic
    from public.contest_topics t
    join public.contest_subjects s on s.id = t.subject_id
    join public.contests c on c.id = s.contest_id
   where t.id = p_topic_id;
  if not found then
    raise exception 'Tópico não encontrado' using errcode = 'P0002';
  end if;

  update public.contest_topics set studied_on = p_studied_on where id = p_topic_id;

  if p_studied_on is null then
    delete from public.topic_reviews r
     where r.topic_id = p_topic_id
       and not public.review_is_done(r.item_id);
    return;
  end if;

  foreach v_interval in array array[1, 7, 30]::smallint[] loop
    select * into v_review
      from public.topic_reviews
     where topic_id = p_topic_id and interval_days = v_interval;

    if found then
      if not public.review_is_done(v_review.item_id) then
        update public.items
           set date = p_studied_on + v_interval
         where id = v_review.item_id;
      end if;
    else
      insert into public.items (kind, area, title, notes, date)
      values (
        'tarefa',
        'estudos',
        left('Revisar ' || v_topic.title, 288) || ' (' || v_interval || case when v_interval = 1 then ' dia)' else ' dias)' end,
        v_topic.subject_name || ' · ' || v_topic.contest_name,
        p_studied_on + v_interval
      )
      returning id into v_item_id;

      insert into public.topic_reviews (topic_id, item_id, interval_days)
      values (p_topic_id, v_item_id, v_interval);
    end if;
  end loop;
end;
$$;

revoke execute on function public.set_topic_studied from public, anon;
grant execute on function public.set_topic_studied to authenticated;
revoke execute on function public.review_is_done from public, anon;
grant execute on function public.review_is_done to authenticated;

comment on function public.set_topic_studied is
  'Marca (dia) ou desmarca (null) um tópico como estudado e mantém as revisões de 1, 7 e 30 dias na agenda.';
