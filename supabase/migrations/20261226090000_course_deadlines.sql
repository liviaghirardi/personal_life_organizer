-- Prazos da faculdade: provas e trabalhos que viram itens da agenda, com
-- lembretes (por padrão 3 dias e 1 dia antes).
--
-- O prazo é um item da agenda (aparece no Hoje e na semana, conclui como
-- qualquer item, muda de data pelo editor de itens); course_deadlines só liga
-- o item à disciplina e diz se é prova ou trabalho.

-- ---------------------------------------------------------------------------
-- Itens com mais de um lembrete. reminder_minutes continua sendo o principal
-- (o do editor de itens); estes são os adicionais, também em minutos antes.
-- ---------------------------------------------------------------------------
alter table public.items
  add column extra_reminder_minutes integer[]
    constraint items_extra_reminders_valid check (
      extra_reminder_minutes is null or (
        cardinality(extra_reminder_minutes) between 1 and 5
        and array_position(extra_reminder_minutes, null) is null
        and 0 <= all (extra_reminder_minutes)
        and 43200 >= all (extra_reminder_minutes)
      )
    );

comment on column public.items.extra_reminder_minutes is
  'Lembretes adicionais, em minutos antes (além de reminder_minutes). Ex.: prazo com 3 dias e 1 dia antes.';

-- ---------------------------------------------------------------------------
-- course_deadlines
-- ---------------------------------------------------------------------------
create type public.deadline_kind as enum ('prova', 'trabalho', 'outro');

create table public.course_deadlines (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  course_id uuid not null,
  item_id uuid not null,
  kind public.deadline_kind not null default 'prova',
  created_at timestamptz not null default now(),

  constraint course_deadlines_item_unique unique (item_id),
  constraint course_deadlines_course_fk foreign key (course_id, user_id)
    references public.courses (id, user_id) on delete cascade,
  -- Excluir o item na agenda tira o prazo da disciplina.
  constraint course_deadlines_item_fk foreign key (item_id, user_id)
    references public.items (id, user_id) on delete cascade
);

comment on table public.course_deadlines is 'Prazos (provas e trabalhos) de uma disciplina; cada um é um item da agenda.';

create index course_deadlines_course_idx on public.course_deadlines (course_id, user_id);
create index course_deadlines_item_user_idx on public.course_deadlines (item_id, user_id);
create index course_deadlines_user_idx on public.course_deadlines (user_id);

-- Excluir o prazo (ou a disciplina) tira o item da agenda.
create function public.delete_deadline_item()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  delete from public.items where id = old.item_id;
  return old;
end;
$$;

create trigger course_deadlines_delete_item
  after delete on public.course_deadlines
  for each row execute function public.delete_deadline_item();

alter table public.course_deadlines enable row level security;
revoke all on public.course_deadlines from anon;

create policy "Prazos: ler os próprios" on public.course_deadlines
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Prazos: criar os próprios" on public.course_deadlines
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Prazos: alterar os próprios" on public.course_deadlines
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Prazos: excluir os próprios" on public.course_deadlines
  for delete to authenticated using ((select auth.uid()) = user_id);

-- A ligação prazo ↔ item não muda; só o tipo pode ser corrigido.
revoke update on public.course_deadlines from authenticated;
grant update (kind) on public.course_deadlines to authenticated;

-- ---------------------------------------------------------------------------
-- create_course_deadline: cria o item da agenda e o prazo numa transação só.
-- security invoker: roda como a pessoa, então o RLS vale (disciplina de
-- outra pessoa = "não encontrada").
--
-- Título na agenda: "<título> · <sigla ou nome da disciplina>".
-- Prova vira evento; trabalho e outro viram tarefa.
-- p_remind_days: dias antes para lembrar (0 = no dia), de 0 a 30.
-- ---------------------------------------------------------------------------
create function public.create_course_deadline(
  p_course_id uuid,
  p_title text,
  p_date date,
  p_kind public.deadline_kind default 'prova',
  p_start_time time default null,
  p_notes text default null,
  p_remind_days integer[] default '{3,1}'
)
returns public.course_deadlines
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_course public.courses;
  v_minutes integer[];
  v_item_id uuid;
  v_deadline public.course_deadlines;
begin
  select * into v_course from public.courses where id = p_course_id;
  if not found then
    raise exception 'Disciplina não encontrada' using errcode = 'P0002';
  end if;
  if coalesce(btrim(p_title), '') = '' then
    raise exception 'Dê um nome para o prazo' using errcode = '22004';
  end if;
  if p_date is null then
    raise exception 'O prazo precisa de uma data' using errcode = '22004';
  end if;
  if exists (select 1 from unnest(coalesce(p_remind_days, '{}')) d where d is null or d not between 0 and 30) then
    raise exception 'Lembretes de 0 a 30 dias antes' using errcode = '22023';
  end if;

  -- Do mais cedo para o mais perto da data, sem repetir.
  select array_agg(d * 1440 order by d desc) into v_minutes
    from (select distinct d from unnest(coalesce(p_remind_days, '{}')) d) s;

  insert into public.items (kind, area, title, notes, date, start_time, reminder_minutes, extra_reminder_minutes)
  values (
    case when p_kind = 'prova' then 'evento' else 'tarefa' end::public.item_kind,
    'estudos',
    left(btrim(p_title), 280) || ' · ' || coalesce(v_course.code, v_course.name),
    nullif(btrim(p_notes), ''),
    p_date,
    p_start_time,
    v_minutes[1],
    nullif(v_minutes[2:], '{}')
  )
  returning id into v_item_id;

  insert into public.course_deadlines (course_id, item_id, kind)
  values (p_course_id, v_item_id, p_kind)
  returning * into v_deadline;

  return v_deadline;
end;
$$;

revoke execute on function public.create_course_deadline from public, anon;
grant execute on function public.create_course_deadline to authenticated;
