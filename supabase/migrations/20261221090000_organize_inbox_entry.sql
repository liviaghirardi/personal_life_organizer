-- Transforma uma captura da caixa de entrada em item, numa transação só:
-- o item nasce e a captura sai juntos, ou nada acontece.
-- security invoker: roda como a usuária, então o RLS das duas tabelas vale.

create function public.organize_inbox_entry(
  p_entry_id uuid,
  p_kind public.item_kind,
  p_title text,
  p_area public.item_area default 'geral',
  p_notes text default null,
  p_date date default null,
  p_start_time time default null,
  p_end_time time default null,
  p_rrule text default null,
  p_reminder_minutes integer default null
)
returns public.items
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_item public.items;
begin
  delete from public.inbox where id = p_entry_id;
  if not found then
    raise exception 'Captura não encontrada' using errcode = 'P0002';
  end if;

  insert into public.items (kind, area, title, notes, date, start_time, end_time, rrule, reminder_minutes)
  values (p_kind, p_area, btrim(p_title), nullif(btrim(p_notes), ''), p_date, p_start_time, p_end_time, p_rrule, p_reminder_minutes)
  returning * into v_item;

  return v_item;
end;
$$;

revoke execute on function public.organize_inbox_entry from public, anon;
grant execute on function public.organize_inbox_entry to authenticated;
