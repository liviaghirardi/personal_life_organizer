-- Revisão semanal (#57): prioridades e aprendizados de cada semana, com
-- lembrete no domingo.
--
-- Os números da semana são calculados no app a partir dos itens. Aqui fica só
-- o que a pessoa escreve; salvar em branco também vale (a revisão foi feita).
--
-- O lembrete segue o da autoavaliação (#55): um item da agenda que se repete
-- todo domingo, apontado por weekly_review_reminders. Sem linha = desligado.
-- Salvar a revisão conclui o domingo daquela semana.

create table public.weekly_reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- Segunda-feira da semana revisada.
  week_start date not null check (extract(isodow from week_start) = 1),
  -- Para a semana seguinte.
  priorities text not null default '' check (char_length(priorities) <= 5000),
  learnings text not null default '' check (char_length(learnings) <= 5000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint weekly_reviews_week_unique unique (user_id, week_start)
);

comment on table public.weekly_reviews is 'Revisão semanal: aprendizados da semana e prioridades da próxima.';

create trigger weekly_reviews_set_updated_at
  before update on public.weekly_reviews
  for each row execute function public.set_updated_at();

create table public.weekly_review_reminders (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  item_id uuid not null,
  created_at timestamptz not null default now(),

  constraint weekly_review_reminders_item_unique unique (item_id),
  -- Excluir o item na agenda desliga o lembrete.
  constraint weekly_review_reminders_item_fk foreign key (item_id, user_id)
    references public.items (id, user_id) on delete cascade
);

comment on table public.weekly_review_reminders is 'Lembrete da revisão semanal ligado: o item da agenda que se repete todo domingo.';

create index weekly_review_reminders_item_user_idx
  on public.weekly_review_reminders (item_id, user_id);

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.weekly_reviews enable row level security;
alter table public.weekly_review_reminders enable row level security;
revoke all on public.weekly_reviews, public.weekly_review_reminders from anon;

create policy "Revisões: ler as próprias" on public.weekly_reviews
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Revisões: criar as próprias" on public.weekly_reviews
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Revisões: alterar as próprias" on public.weekly_reviews
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Revisões: excluir as próprias" on public.weekly_reviews
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy "Lembrete da revisão: ler o próprio" on public.weekly_review_reminders
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Lembrete da revisão: criar o próprio" on public.weekly_review_reminders
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Lembrete da revisão: excluir o próprio" on public.weekly_review_reminders
  for delete to authenticated using ((select auth.uid()) = user_id);
revoke update on public.weekly_review_reminders from authenticated;

-- ---------------------------------------------------------------------------
-- Revisão salva → conclui o domingo da semana.
-- ---------------------------------------------------------------------------
create function public.complete_weekly_review_reminder()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  insert into public.item_completions (user_id, item_id, occurrence_date)
  select new.user_id, r.item_id, new.week_start + 6
    from public.weekly_review_reminders r
    join public.items i on i.id = r.item_id
   where r.user_id = new.user_id and i.date <= new.week_start + 6
  on conflict (item_id, occurrence_date) do nothing;
  return null;
end;
$$;

create trigger weekly_reviews_complete_reminder
  after insert on public.weekly_reviews
  for each row execute function public.complete_weekly_review_reminder();

-- Desligar o lembrete tira o item da agenda.
create function public.delete_weekly_review_reminder_item()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  delete from public.items where id = old.item_id;
  return null;
end;
$$;

create trigger weekly_review_reminders_delete_item
  after delete on public.weekly_review_reminders
  for each row execute function public.delete_weekly_review_reminder_item();

-- ---------------------------------------------------------------------------
-- Ligar o lembrete. p_first: o domingo desta semana, pelo "hoje" da pessoa.
-- Se o item foi arquivado ou mudado na agenda, volta ao normal.
-- ---------------------------------------------------------------------------
create function public.enable_weekly_review_reminder(p_first date)
returns public.weekly_review_reminders
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_reminder public.weekly_review_reminders;
  v_item_id uuid;
begin
  if p_first is null or extract(isodow from p_first) <> 7 then
    raise exception 'O lembrete precisa cair num domingo' using errcode = '22023';
  end if;

  select * into v_reminder from public.weekly_review_reminders
   where user_id = (select auth.uid());

  if found then
    update public.items
       set date = p_first, rrule = 'FREQ=WEEKLY;BYDAY=SU', reminder_minutes = 0, archived_at = null
     where id = v_reminder.item_id;
  else
    insert into public.items (kind, area, title, notes, date, rrule, reminder_minutes)
    values ('lembrete', 'geral', 'Fazer a revisão da semana',
      'Em Revisão semanal, no menu.', p_first, 'FREQ=WEEKLY;BYDAY=SU', 0)
    returning id into v_item_id;

    insert into public.weekly_review_reminders (item_id) values (v_item_id)
    returning * into v_reminder;
  end if;

  -- Semana já revisada não precisa de lembrete.
  insert into public.item_completions (item_id, occurrence_date)
  select v_reminder.item_id, w.week_start + 6
    from public.weekly_reviews w
   where w.user_id = (select auth.uid()) and w.week_start + 6 >= p_first
  on conflict (item_id, occurrence_date) do nothing;

  return v_reminder;
end;
$$;

revoke execute on function public.enable_weekly_review_reminder(date) from public, anon;
grant execute on function public.enable_weekly_review_reminder(date) to authenticated;
