-- Profissional (#55): autoavaliação mensal, com lembrete no fim do mês.
--
-- Uma autoavaliação por mês, com três campos: no que fui bem, o que melhorar
-- e a meta. Dá para deixar campos em branco, mas não os três.
--
-- O lembrete é um item da agenda que se repete no último dia do mês (a mesma
-- regra das contas que vencem no dia 31). career_review_reminders diz qual é
-- o item: sem linha = lembrete desligado. Escrever a autoavaliação de um mês
-- conclui o lembrete daquele mês; excluir reabre.

-- ---------------------------------------------------------------------------
-- career_self_reviews
-- ---------------------------------------------------------------------------
create table public.career_self_reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- Sempre o dia 1 do mês avaliado.
  month date not null check (extract(day from month) = 1),
  went_well text not null default '' check (char_length(went_well) <= 5000),
  to_improve text not null default '' check (char_length(to_improve) <= 5000),
  goal text not null default '' check (char_length(goal) <= 5000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint career_self_reviews_month_unique unique (user_id, month),
  constraint career_self_reviews_not_empty
    check (btrim(went_well || to_improve || goal, E' \t\r\n') <> '')
);

comment on table public.career_self_reviews is 'Autoavaliação profissional, uma por mês: no que fui bem, o que melhorar e a meta.';

create trigger career_self_reviews_set_updated_at
  before update on public.career_self_reviews
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- career_review_reminders: o item da agenda que lembra (no máximo um).
-- ---------------------------------------------------------------------------
create table public.career_review_reminders (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  item_id uuid not null,
  created_at timestamptz not null default now(),

  constraint career_review_reminders_item_unique unique (item_id),
  -- Excluir o item na agenda desliga o lembrete.
  constraint career_review_reminders_item_fk foreign key (item_id, user_id)
    references public.items (id, user_id) on delete cascade
);

comment on table public.career_review_reminders is 'Lembrete da autoavaliação ligado: o item da agenda que se repete no último dia do mês.';

create index career_review_reminders_item_user_idx
  on public.career_review_reminders (item_id, user_id);

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.career_self_reviews enable row level security;
alter table public.career_review_reminders enable row level security;
revoke all on public.career_self_reviews, public.career_review_reminders from anon;

create policy "Autoavaliações: ler as próprias" on public.career_self_reviews
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Autoavaliações: criar as próprias" on public.career_self_reviews
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Autoavaliações: alterar as próprias" on public.career_self_reviews
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Autoavaliações: excluir as próprias" on public.career_self_reviews
  for delete to authenticated using ((select auth.uid()) = user_id);

-- O mês não muda depois de criado (o lembrete concluído depende dele).
revoke update on public.career_self_reviews from authenticated;
grant update (went_well, to_improve, goal) on public.career_self_reviews to authenticated;

create policy "Lembrete da autoavaliação: ler o próprio" on public.career_review_reminders
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Lembrete da autoavaliação: criar o próprio" on public.career_review_reminders
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Lembrete da autoavaliação: excluir o próprio" on public.career_review_reminders
  for delete to authenticated using ((select auth.uid()) = user_id);
revoke update on public.career_review_reminders from authenticated;

-- ---------------------------------------------------------------------------
-- Autoavaliação ↔ ocorrência do lembrete.
-- ---------------------------------------------------------------------------
create function public.month_last_day(p_date date)
returns date
language sql
immutable
set search_path = ''
as $$
  select (date_trunc('month', p_date::timestamp) + interval '1 month - 1 day')::date;
$$;

create function public.complete_review_reminder()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  insert into public.item_completions (user_id, item_id, occurrence_date)
  select new.user_id, r.item_id, public.month_last_day(new.month)
    from public.career_review_reminders r
    join public.items i on i.id = r.item_id
   where r.user_id = new.user_id
     and i.date <= public.month_last_day(new.month)
  on conflict (item_id, occurrence_date) do nothing;
  return null;
end;
$$;

create trigger career_self_reviews_complete_reminder
  after insert on public.career_self_reviews
  for each row execute function public.complete_review_reminder();

create function public.reopen_review_reminder()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  delete from public.item_completions c
   using public.career_review_reminders r
   where r.user_id = old.user_id
     and c.item_id = r.item_id
     and c.occurrence_date = public.month_last_day(old.month);
  return null;
end;
$$;

create trigger career_self_reviews_reopen_reminder
  after delete on public.career_self_reviews
  for each row execute function public.reopen_review_reminder();

-- Desligar o lembrete tira o item da agenda.
create function public.delete_review_reminder_item()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  delete from public.items where id = old.item_id;
  return null;
end;
$$;

create trigger career_review_reminders_delete_item
  after delete on public.career_review_reminders
  for each row execute function public.delete_review_reminder_item();

-- ---------------------------------------------------------------------------
-- Ligar o lembrete. p_first: último dia do mês atual (o app calcula com o
-- "hoje" da pessoa). Se o item existe mas foi arquivado ou mudado na agenda,
-- ele volta ao normal. security invoker: o RLS vale.
-- ---------------------------------------------------------------------------
create function public.enable_review_reminder(p_first date)
returns public.career_review_reminders
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_reminder public.career_review_reminders;
  v_item_id uuid;
begin
  if p_first is null or p_first <> public.month_last_day(p_first) then
    raise exception 'O lembrete precisa cair no último dia do mês' using errcode = '22023';
  end if;

  select * into v_reminder from public.career_review_reminders
   where user_id = (select auth.uid());

  if found then
    update public.items
       set date = p_first, rrule = public.bill_rrule(31), reminder_minutes = 0, archived_at = null
     where id = v_reminder.item_id;
  else
    insert into public.items (kind, area, title, notes, date, rrule, reminder_minutes)
    values ('lembrete', 'estudos', 'Fazer a autoavaliação do mês',
      'Em Estudos e carreira, na aba Profissional.', p_first, public.bill_rrule(31), 0)
    returning id into v_item_id;

    insert into public.career_review_reminders (item_id) values (v_item_id)
    returning * into v_reminder;
  end if;

  -- Meses já avaliados não precisam de lembrete.
  insert into public.item_completions (item_id, occurrence_date)
  select v_reminder.item_id, public.month_last_day(s.month)
    from public.career_self_reviews s
   where s.user_id = (select auth.uid()) and s.month >= date_trunc('month', p_first::timestamp)::date
  on conflict (item_id, occurrence_date) do nothing;

  return v_reminder;
end;
$$;

revoke execute on function public.enable_review_reminder(date), public.month_last_day(date)
  from public, anon;
grant execute on function public.enable_review_reminder(date), public.month_last_day(date)
  to authenticated;
