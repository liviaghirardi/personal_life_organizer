-- Cronograma do concurso: tarefa "Estudar <tópico>" na agenda, plano da semana,
-- dias sem estudo e reajuste (empurrar, redistribuir até a prova, pular dias)
-- com prévia e desfazer. Toda a regra fica no banco para o app e o conector
-- do Claude usarem a mesma lógica.

-- ---------------------------------------------------------------------------
-- Plano de estudo da semana
-- ---------------------------------------------------------------------------
alter table public.contests
  -- Minutos de estudo em cada dia, de segunda (1º) a domingo (7º).
  add column study_minutes smallint[] not null default '{120,120,120,120,120,0,0}',
  -- Tempo de estudo de um tópico, para saber quantos cabem no dia.
  add column topic_minutes smallint not null default 60,
  add constraint contests_study_minutes_week check (
    array_length(study_minutes, 1) = 7
    and array_position(study_minutes, null) is null
    and 0 <= all (study_minutes)
    and 1440 >= all (study_minutes)
  ),
  add constraint contests_topic_minutes_range check (topic_minutes between 15 and 600);

comment on column public.contests.study_minutes is 'Minutos de estudo de segunda (1º) a domingo (7º).';
comment on column public.contests.topic_minutes is 'Tempo de estudo de um tópico, em minutos.';

-- ---------------------------------------------------------------------------
-- Tarefa de estudo de cada tópico
-- ---------------------------------------------------------------------------
alter table public.contest_topics
  add column study_item_id uuid,
  add constraint contest_topics_study_item_unique unique (study_item_id),
  add constraint contest_topics_study_item_fk foreign key (study_item_id, user_id)
    references public.items (id, user_id) on delete set null (study_item_id);

comment on column public.contest_topics.study_item_id is 'Tarefa "Estudar <tópico>" na agenda (o dia planejado).';

create index contest_topics_study_item_user_idx on public.contest_topics (study_item_id, user_id)
  where study_item_id is not null;

-- Excluir o tópico tira também a tarefa de estudo da agenda.
create function public.delete_topic_study_item()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.study_item_id is not null then
    delete from public.items where id = old.study_item_id;
  end if;
  return old;
end;
$$;

create trigger contest_topics_delete_study_item
  after delete on public.contest_topics
  for each row execute function public.delete_topic_study_item();

-- ---------------------------------------------------------------------------
-- Dias sem estudo (viagem, plantão...)
-- ---------------------------------------------------------------------------
create table public.contest_days_off (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  contest_id uuid not null,
  day date not null,
  created_at timestamptz not null default now(),

  constraint contest_days_off_unique unique (contest_id, day),
  constraint contest_days_off_contest_fk foreign key (contest_id, user_id)
    references public.contests (id, user_id) on delete cascade
);

comment on table public.contest_days_off is 'Dias sem estudo de um concurso: o cronograma não coloca nada neles.';

create index contest_days_off_contest_user_idx on public.contest_days_off (contest_id, user_id);
create index contest_days_off_user_idx on public.contest_days_off (user_id);

-- ---------------------------------------------------------------------------
-- Reajustes aplicados (para desfazer)
-- ---------------------------------------------------------------------------
create table public.schedule_adjustments (
  id uuid primary key default gen_random_uuid(),
  -- Ordem dos reajustes (created_at empata dentro da mesma transação).
  seq bigint generated always as identity,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  contest_id uuid not null,
  mode text not null check (mode in ('empurrar', 'redistribuir', 'pular')),
  params jsonb not null default '{}',
  -- [{ item_id, from, to, created }]: o que mudou, para desfazer.
  changes jsonb not null default '[]',
  created_at timestamptz not null default now(),
  undone_at timestamptz,

  constraint schedule_adjustments_contest_fk foreign key (contest_id, user_id)
    references public.contests (id, user_id) on delete cascade
);

comment on table public.schedule_adjustments is 'Histórico de reajustes do cronograma; o último pode ser desfeito.';

create index schedule_adjustments_contest_user_idx
  on public.schedule_adjustments (contest_id, user_id, seq desc);
create index schedule_adjustments_user_idx on public.schedule_adjustments (user_id);

alter table public.contest_days_off enable row level security;
alter table public.schedule_adjustments enable row level security;
revoke all on public.contest_days_off, public.schedule_adjustments from anon;

create policy "Dias sem estudo: ler os próprios" on public.contest_days_off
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Dias sem estudo: criar os próprios" on public.contest_days_off
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Dias sem estudo: excluir os próprios" on public.contest_days_off
  for delete to authenticated using ((select auth.uid()) = user_id);
revoke update on public.contest_days_off from authenticated;

create policy "Reajustes: ler os próprios" on public.schedule_adjustments
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Reajustes: criar os próprios" on public.schedule_adjustments
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Reajustes: alterar os próprios" on public.schedule_adjustments
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "Reajustes: excluir os próprios" on public.schedule_adjustments
  for delete to authenticated using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- Marcar como estudado agora também conclui a tarefa de estudo
-- ---------------------------------------------------------------------------
create or replace function public.set_topic_studied(p_topic_id uuid, p_studied_on date)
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
  select t.id, t.title, t.study_item_id, s.name as subject_name, c.name as contest_name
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
    if v_topic.study_item_id is not null then
      delete from public.item_completions where item_id = v_topic.study_item_id;
    end if;
    return;
  end if;

  -- A tarefa de estudo vai para o dia em que estudou e fica concluída.
  if v_topic.study_item_id is not null and not public.review_is_done(v_topic.study_item_id) then
    update public.items set date = p_studied_on where id = v_topic.study_item_id;
    insert into public.item_completions (item_id, occurrence_date)
    values (v_topic.study_item_id, p_studied_on)
    on conflict (item_id, occurrence_date) do nothing;
  end if;

  foreach v_interval in array array[1, 7, 30]::smallint[] loop
    select * into v_review
      from public.topic_reviews
     where topic_id = p_topic_id and interval_days = v_interval;

    if found then
      if not public.review_is_done(v_review.item_id) then
        update public.items set date = p_studied_on + v_interval where id = v_review.item_id;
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

-- Concluir "Estudar <tópico>" na agenda marca o tópico como estudado
-- (e cria as revisões); desmarcar desfaz. Excluir a tarefa não mexe no tópico.
create function public.sync_topic_from_study_item()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_topic_id uuid;
  v_studied date;
begin
  if tg_op = 'INSERT' then
    select id, studied_on into v_topic_id, v_studied
      from public.contest_topics where study_item_id = new.item_id;
    if found and v_studied is null then
      perform public.set_topic_studied(v_topic_id, new.occurrence_date);
    end if;
    return new;
  end if;

  select id, studied_on into v_topic_id, v_studied
    from public.contest_topics where study_item_id = old.item_id;
  if found and v_studied is not null
     and exists (select 1 from public.items where id = old.item_id) then
    perform public.set_topic_studied(v_topic_id, null);
  end if;
  return old;
end;
$$;

create trigger item_completions_sync_topic
  after insert or delete on public.item_completions
  for each row execute function public.sync_topic_from_study_item();

-- ---------------------------------------------------------------------------
-- Reajuste do cronograma
-- ---------------------------------------------------------------------------

-- Próximo dia depois de p_day que não é dia sem estudo (e, para estudo,
-- que tem minutos no plano da semana).
create function public.next_free_day(p_day date, p_days_off date[], p_minutes smallint[])
returns date
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_day date := p_day;
begin
  for i in 1..400 loop
    v_day := v_day + 1;
    if not (v_day = any (coalesce(p_days_off, '{}')))
       and (p_minutes is null or p_minutes[extract(isodow from v_day)::int] > 0) then
      return v_day;
    end if;
  end loop;
  return p_day + 1;
end;
$$;

/*
  adjust_contest_schedule: calcula (p_apply = false) ou aplica (true) um reajuste.

  p_mode = 'empurrar'      adia em p_days dias tudo o que está pendente a partir de p_from.
  p_mode = 'redistribuir'  espalha os tópicos ainda não estudados de p_from (ou hoje)
                           até a véspera da prova, alternando as matérias e
                           respeitando os minutos do dia e os dias sem estudo.
  p_mode = 'pular'         guarda p_dates como dias sem estudo e leva o que caía
                           neles para o próximo dia livre.

  Itens concluídos nunca mudam. Revisões só andam para frente, então nunca
  ficam antes do intervalo de 1, 7 ou 30 dias depois do estudo.

  Retorna { applied, adjustment_id, changes: [{ item_id, topic_id, title, kind, from, to }],
            unplaced: [títulos que não couberam até a prova] }.
*/
create function public.adjust_contest_schedule(
  p_contest_id uuid,
  p_mode text,
  p_apply boolean default false,
  p_from date default null,
  p_days integer default null,
  p_dates date[] default null
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_contest public.contests;
  v_from date := coalesce(p_from, current_date);
  v_days_off date[];
  v_day date;
  v_left integer;
  v_capacity integer;
  v_topic record;
  v_move record;
  v_item_id uuid;
  v_unplaced text[] := '{}';
  v_changes jsonb := '[]';
  v_saved jsonb := '[]';
  v_added date[] := '{}';
  v_adjustment_id uuid;
begin
  select * into v_contest from public.contests where id = p_contest_id;
  if not found then
    raise exception 'Concurso não encontrado' using errcode = 'P0002';
  end if;

  select coalesce(array_agg(day), '{}') into v_days_off
    from public.contest_days_off where contest_id = p_contest_id;

  create temp table if not exists _lune_moves (
    item_id uuid,
    topic_id uuid,
    title text,
    kind text,
    from_date date,
    to_date date
  ) on commit drop;
  truncate _lune_moves;

  -- Itens pendentes do concurso: tarefas de estudo e revisões não concluídas.
  create temp table if not exists _lune_pending (
    item_id uuid,
    topic_id uuid,
    title text,
    kind text,
    date date
  ) on commit drop;
  truncate _lune_pending;

  insert into _lune_pending
  select i.id, t.id, i.title, 'estudo', i.date
    from public.contest_topics t
    join public.contest_subjects s on s.id = t.subject_id
    join public.items i on i.id = t.study_item_id
   where s.contest_id = p_contest_id
     and i.date is not null
     and not public.review_is_done(i.id)
  union all
  select i.id, t.id, i.title, 'revisao', i.date
    from public.topic_reviews r
    join public.contest_topics t on t.id = r.topic_id
    join public.contest_subjects s on s.id = t.subject_id
    join public.items i on i.id = r.item_id
   where s.contest_id = p_contest_id
     and i.date is not null
     and not public.review_is_done(i.id);

  if p_mode = 'empurrar' then
    if p_days is null or p_days not between 1 and 365 then
      raise exception 'Escolha de 1 a 365 dias para empurrar' using errcode = '22023';
    end if;
    insert into _lune_moves
    select item_id, topic_id, title, kind, date, date + p_days
      from _lune_pending where date >= v_from;

  elsif p_mode = 'pular' then
    if p_dates is null or cardinality(p_dates) = 0 then
      raise exception 'Escolha pelo menos um dia para pular' using errcode = '22023';
    end if;
    select array_agg(distinct d) into v_added
      from unnest(p_dates) as d where not (d = any (v_days_off));
    v_days_off := v_days_off || coalesce(v_added, '{}');
    insert into _lune_moves
    select item_id, topic_id, title, kind, date,
           public.next_free_day(
             date, v_days_off,
             case when kind = 'estudo' then v_contest.study_minutes end
           )
      from _lune_pending where date = any (p_dates);

  elsif p_mode = 'redistribuir' then
    if v_contest.exam_date is null then
      raise exception 'Adicione a data da prova para redistribuir' using errcode = '22023';
    end if;
    v_from := greatest(v_from, current_date);
    v_day := v_from - 1;
    v_left := 0;

    for v_topic in
      select t.id, t.title, t.study_item_id, i.date as current_date_, s.name as subject_name
        from (
          select t.*, row_number() over (partition by t.subject_id order by t.position, t.created_at) as rn
            from public.contest_topics t
        ) t
        join public.contest_subjects s on s.id = t.subject_id
        left join public.items i on i.id = t.study_item_id
       where s.contest_id = p_contest_id
         and t.studied_on is null
         and (t.study_item_id is null or not public.review_is_done(t.study_item_id))
       order by t.rn, s.position, s.created_at
    loop
      -- Próximo dia com espaço.
      while v_left = 0 loop
        v_day := public.next_free_day(v_day, v_days_off, v_contest.study_minutes);
        exit when v_day >= v_contest.exam_date;
        v_capacity := greatest(1, v_contest.study_minutes[extract(isodow from v_day)::int] / v_contest.topic_minutes);
        v_left := v_capacity;
      end loop;

      if v_day >= v_contest.exam_date then
        v_unplaced := v_unplaced || v_topic.title;
        continue;
      end if;

      v_left := v_left - 1;
      if v_topic.current_date_ is distinct from v_day then
        insert into _lune_moves values (
          v_topic.study_item_id, v_topic.id, 'Estudar ' || v_topic.title, 'estudo',
          v_topic.current_date_, v_day
        );
      end if;
    end loop;

  else
    raise exception 'Modo de reajuste desconhecido: %', p_mode using errcode = '22023';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
           'item_id', item_id, 'topic_id', topic_id, 'title', title, 'kind', kind,
           'from', from_date, 'to', to_date
         ) order by to_date, title), '[]')
    into v_changes from _lune_moves;

  if not p_apply then
    return jsonb_build_object('applied', false, 'adjustment_id', null,
                              'changes', v_changes, 'unplaced', to_jsonb(v_unplaced));
  end if;

  -- Aplicar.
  for v_move in select * from _lune_moves loop
    if v_move.item_id is null then
      insert into public.items (kind, area, title, notes, date)
      select 'tarefa', 'estudos', left(v_move.title, 300), s.name || ' · ' || v_contest.name, v_move.to_date
        from public.contest_topics t join public.contest_subjects s on s.id = t.subject_id
       where t.id = v_move.topic_id
      returning id into v_item_id;
      update public.contest_topics set study_item_id = v_item_id where id = v_move.topic_id;
      v_saved := v_saved || jsonb_build_object('item_id', v_item_id, 'from', null, 'to', v_move.to_date, 'created', true);
    else
      update public.items set date = v_move.to_date where id = v_move.item_id;
      v_saved := v_saved || jsonb_build_object('item_id', v_move.item_id, 'from', v_move.from_date, 'to', v_move.to_date, 'created', false);
    end if;
  end loop;

  if p_mode = 'pular' and cardinality(coalesce(v_added, '{}')) > 0 then
    insert into public.contest_days_off (contest_id, day)
    select p_contest_id, d from unnest(v_added) as d
    on conflict (contest_id, day) do nothing;
  end if;

  insert into public.schedule_adjustments (contest_id, mode, params, changes)
  values (
    p_contest_id,
    p_mode,
    jsonb_build_object('from', v_from, 'days', p_days, 'dates', p_dates, 'days_off_added', coalesce(v_added, '{}')),
    v_saved
  )
  returning id into v_adjustment_id;

  return jsonb_build_object('applied', true, 'adjustment_id', v_adjustment_id,
                            'changes', v_changes, 'unplaced', to_jsonb(v_unplaced));
end;
$$;

/*
  undo_schedule_adjustment: desfaz o último reajuste de um concurso.
  Volta as datas que ainda estão como o reajuste deixou (o que foi concluído
  ou mudado à mão depois fica como está), apaga as tarefas de estudo que ele
  criou e ainda estão pendentes e devolve os dias sem estudo que ele marcou.
*/
create function public.undo_schedule_adjustment(p_adjustment_id uuid)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_adj public.schedule_adjustments;
  v_change jsonb;
  v_restored integer := 0;
  v_count integer;
begin
  select * into v_adj from public.schedule_adjustments
   where id = p_adjustment_id and undone_at is null;
  if not found then
    raise exception 'Reajuste não encontrado' using errcode = 'P0002';
  end if;

  if exists (
    select 1 from public.schedule_adjustments
     where contest_id = v_adj.contest_id and undone_at is null and seq > v_adj.seq
  ) then
    raise exception 'Só dá para desfazer o último reajuste' using errcode = 'P0001';
  end if;

  for v_change in select * from jsonb_array_elements(v_adj.changes) loop
    if (v_change ->> 'created')::boolean then
      delete from public.items
       where id = (v_change ->> 'item_id')::uuid
         and not public.review_is_done(id);
    else
      update public.items
         set date = (v_change ->> 'from')::date
       where id = (v_change ->> 'item_id')::uuid
         and date = (v_change ->> 'to')::date
         and not public.review_is_done(id);
    end if;
    get diagnostics v_count = row_count;
    v_restored := v_restored + v_count;
  end loop;

  delete from public.contest_days_off
   where contest_id = v_adj.contest_id
     and day in (select (jsonb_array_elements_text(v_adj.params -> 'days_off_added'))::date);

  update public.schedule_adjustments set undone_at = now() where id = p_adjustment_id;

  return jsonb_build_object('restored', v_restored);
end;
$$;

revoke execute on function public.adjust_contest_schedule from public, anon;
grant execute on function public.adjust_contest_schedule to authenticated;
revoke execute on function public.undo_schedule_adjustment from public, anon;
grant execute on function public.undo_schedule_adjustment to authenticated;
revoke execute on function public.next_free_day from public, anon;
grant execute on function public.next_free_day to authenticated;

comment on function public.adjust_contest_schedule is
  'Reajusta o cronograma do concurso (empurrar, redistribuir, pular); p_apply = false só mostra a prévia.';
comment on function public.undo_schedule_adjustment is 'Desfaz o último reajuste do cronograma de um concurso.';
