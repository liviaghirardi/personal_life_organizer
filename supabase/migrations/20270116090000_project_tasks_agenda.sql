-- Projetos pessoais (#62): a tarefa com data é um item da agenda, e as duas
-- pontas andam juntas.
--   - concluir (ou reabrir) de um lado conclui (ou reabre) do outro;
--   - mudar o nome de um lado muda do outro;
--   - a data da tarefa é a do item; mudar o dia de uma tarefa já feita leva a
--     conclusão junto.
-- Se o item for transformado numa repetição pela agenda, concluir deixa de ser
-- sincronizado: um dia feito não conclui a tarefa do projeto.

-- Tarefa concluída ou reaberta no projeto → item da agenda.
create function public.sync_project_task_done()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.done_on is null then
    delete from public.item_completions c
     using public.items i
     where i.id = new.item_id and i.rrule is null and c.item_id = i.id;
  elsif old.done_on is null then
    insert into public.item_completions (user_id, item_id, occurrence_date)
    select new.user_id, i.id, coalesce(i.date, new.done_on)
      from public.items i
     where i.id = new.item_id and i.rrule is null
    on conflict (item_id, occurrence_date) do nothing;
  end if;
  return null;
end;
$$;

create trigger project_tasks_sync_done
  after update of done_on on public.project_tasks
  for each row when (new.item_id is not null and new.done_on is distinct from old.done_on)
  execute function public.sync_project_task_done();

-- Item concluído na agenda → tarefa do projeto.
create function public.finish_project_task_from_completion()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  update public.project_tasks t set done_on = current_date
    from public.items i
   where t.item_id = new.item_id and t.done_on is null
     and i.id = t.item_id and i.rrule is null;
  return null;
end;
$$;

create trigger item_completions_finish_project_task
  after insert on public.item_completions
  for each row execute function public.finish_project_task_from_completion();

-- Item reaberto na agenda → tarefa do projeto. Se o próprio item foi excluído,
-- a junção não acha nada e a tarefa continua feita.
create function public.reopen_project_task_from_completion()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  update public.project_tasks t set done_on = null
    from public.items i
   where t.item_id = old.item_id and t.done_on is not null
     and i.id = t.item_id and i.rrule is null
     and not exists (select 1 from public.item_completions c where c.item_id = i.id);
  return null;
end;
$$;

create trigger item_completions_reopen_project_task
  after delete on public.item_completions
  for each row execute function public.reopen_project_task_from_completion();

-- Nome e dia mudados no item.
create function public.sync_project_task_from_item()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  update public.project_tasks set title = new.title
   where item_id = new.id and title is distinct from new.title;

  if new.rrule is null and old.rrule is null and new.date is not null
     and new.date is distinct from old.date
     and exists (select 1 from public.project_tasks t where t.item_id = new.id and t.done_on is not null)
  then
    -- A conclusão nova entra antes de a antiga sair: a tarefa não reabre no meio.
    insert into public.item_completions (user_id, item_id, occurrence_date)
    values (new.user_id, new.id, new.date)
    on conflict (item_id, occurrence_date) do nothing;
    delete from public.item_completions where item_id = new.id and occurrence_date <> new.date;
  end if;
  return null;
end;
$$;

create trigger items_sync_project_task
  after update of title, date on public.items
  for each row when (
    new.title is distinct from old.title or new.date is distinct from old.date
  )
  execute function public.sync_project_task_from_item();

-- ---------------------------------------------------------------------------
-- Criar e editar a tarefa e o item da agenda de uma vez.
-- security invoker: o RLS das tabelas vale.
-- ---------------------------------------------------------------------------
create function public.update_project_task(p_id uuid, p_title text, p_date date default null)
returns public.project_tasks
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_task public.project_tasks;
  v_item uuid;
begin
  update public.project_tasks set title = btrim(p_title) where id = p_id returning * into v_task;
  if not found then
    raise exception 'Tarefa não encontrada' using errcode = 'P0002';
  end if;

  if p_date is null then
    -- A chave estrangeira limpa item_id.
    delete from public.items where id = v_task.item_id;
  elsif v_task.item_id is not null then
    update public.items set title = v_task.title, date = p_date where id = v_task.item_id;
  else
    insert into public.items (kind, area, title, date)
    values ('tarefa', 'projetos', v_task.title, p_date)
    returning id into v_item;
    update public.project_tasks set item_id = v_item where id = p_id;
    if v_task.done_on is not null then
      insert into public.item_completions (item_id, occurrence_date) values (v_item, p_date);
    end if;
  end if;

  select * into v_task from public.project_tasks where id = p_id;
  return v_task;
end;
$$;

create function public.create_project_task(p_project_id uuid, p_title text, p_date date default null)
returns public.project_tasks
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
begin
  insert into public.project_tasks (project_id, title, position)
  values (
    p_project_id, btrim(p_title),
    (select coalesce(max(position) + 1, 0) from public.project_tasks where project_id = p_project_id)
  )
  returning id into v_id;
  return public.update_project_task(v_id, p_title, p_date);
end;
$$;

-- ---------------------------------------------------------------------------
-- move_project: muda o projeto de coluna no quadro e refaz a ordem dela.
--   p_before: o projeto que fica logo depois; null = fim da coluna.
--   p_today:  o "hoje" da pessoa, para a data de conclusão.
-- ---------------------------------------------------------------------------
create function public.move_project(
  p_id uuid,
  p_status public.project_status,
  p_today date,
  p_before uuid default null
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  update public.projects
     set status = p_status,
         completed_on = case when p_status = 'concluido' then coalesce(completed_on, p_today) end
   where id = p_id;
  if not found then
    raise exception 'Projeto não encontrado' using errcode = 'P0002';
  end if;

  with others as (
    select id, row_number() over (order by position, created_at, id) * 2 as n
      from public.projects where status = p_status and id <> p_id
  ), slots as (
    select id, n from others
    union all
    select p_id, coalesce(
      (select n - 1 from others where id = p_before),
      (select max(n) + 1 from others),
      1
    )
  ), ranked as (
    select id, row_number() over (order by n) - 1 as pos from slots
  )
  update public.projects p set position = r.pos
    from ranked r
   where p.id = r.id and p.position <> r.pos;
end;
$$;

revoke execute on function public.create_project_task, public.update_project_task, public.move_project
  from public, anon;
grant execute on function public.create_project_task, public.update_project_task, public.move_project
  to authenticated;
