-- Modelo central do LUNÉ: itens (tarefas, eventos, lembretes e hábitos),
-- conclusões por ocorrência e caixa de entrada de capturas rápidas.

-- Áreas do LUNÉ: os módulos onde um item pode morar.
create type public.item_area as enum (
  'geral',
  'agenda',
  'estudos',
  'financeiro',
  'saude',
  'projetos',
  'biblioteca',
  'metas',
  'diario'
);

create type public.item_kind as enum ('tarefa', 'evento', 'lembrete', 'habito');

-- ---------------------------------------------------------------------------
-- items
-- ---------------------------------------------------------------------------
create table public.items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind public.item_kind not null default 'tarefa',
  area public.item_area not null default 'geral',
  title text not null check (char_length(btrim(title)) between 1 and 300),
  notes text check (char_length(notes) <= 20000),
  -- Data da (primeira) ocorrência. Sem data = item solto, ainda sem dia.
  date date,
  -- Horários locais. Sem start_time = dia inteiro.
  start_time time,
  end_time time,
  -- Regra de repetição no formato RFC 5545 (ex.: 'FREQ=WEEKLY;BYDAY=MO,WE').
  -- A data de início é a coluna date.
  rrule text check (char_length(rrule) <= 500),
  -- Lembrete: quantos minutos antes do horário (ou do início do dia).
  reminder_minutes integer check (reminder_minutes between 0 and 43200),
  -- Prioridade do dia (a Visão geral mostra até 3).
  is_priority boolean not null default false,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint items_rrule_needs_date check (rrule is null or date is not null),
  constraint items_time_needs_date check (start_time is null or date is not null),
  constraint items_end_after_start check (
    end_time is null or (start_time is not null and end_time > start_time)
  )
);

comment on table public.items is 'Tudo o que tem dia ou pode ser feito: tarefas, eventos, lembretes e hábitos de todos os módulos.';
comment on column public.items.rrule is 'Repetição RFC 5545 sem DTSTART; a data de início é items.date.';

create index items_user_date_idx on public.items (user_id, date) where archived_at is null;
create index items_user_area_idx on public.items (user_id, area) where archived_at is null;
create index items_user_recurring_idx on public.items (user_id) where rrule is not null and archived_at is null;

create trigger items_set_updated_at
  before update on public.items
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- item_completions: concluir uma ocorrência não conclui as outras.
-- Um item sem repetição tem no máximo uma conclusão, na própria data.
-- ---------------------------------------------------------------------------
create table public.item_completions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  item_id uuid not null references public.items (id) on delete cascade,
  -- Dia da ocorrência concluída (para item sem data, o dia em que foi feito).
  occurrence_date date not null,
  completed_at timestamptz not null default now(),

  constraint item_completions_unique unique (item_id, occurrence_date)
);

comment on table public.item_completions is 'Conclusões por ocorrência: marcar o dia 10 de um hábito não marca o dia 11.';

create index item_completions_user_date_idx on public.item_completions (user_id, occurrence_date);

-- ---------------------------------------------------------------------------
-- inbox: capturas rápidas, ainda por organizar.
-- ---------------------------------------------------------------------------
create table public.inbox (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  content text not null check (char_length(btrim(content)) between 1 and 2000),
  area public.item_area,
  rrule text check (char_length(rrule) <= 500),
  remind_at timestamptz,
  created_at timestamptz not null default now()
);

comment on table public.inbox is 'Caixa de entrada: o que foi anotado no botão + e ainda não virou item.';

create index inbox_user_created_idx on public.inbox (user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- RLS: cada usuária só lê e escreve os próprios dados.
-- ---------------------------------------------------------------------------
alter table public.items enable row level security;
alter table public.item_completions enable row level security;
alter table public.inbox enable row level security;

revoke all on public.items, public.item_completions, public.inbox from anon;

create policy "Itens: ler os próprios" on public.items
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Itens: criar os próprios" on public.items
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Itens: alterar os próprios" on public.items
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "Itens: excluir os próprios" on public.items
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy "Conclusões: ler as próprias" on public.item_completions
  for select to authenticated using ((select auth.uid()) = user_id);
-- Só dá para concluir um item que também é seu.
create policy "Conclusões: criar as próprias" on public.item_completions
  for insert to authenticated with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.items i
      where i.id = item_id and i.user_id = (select auth.uid())
    )
  );
create policy "Conclusões: excluir as próprias" on public.item_completions
  for delete to authenticated using ((select auth.uid()) = user_id);
-- Conclusões não são editadas: desmarcar = excluir.
revoke update on public.item_completions from authenticated;

create policy "Caixa de entrada: ler a própria" on public.inbox
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Caixa de entrada: criar na própria" on public.inbox
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Caixa de entrada: alterar a própria" on public.inbox
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "Caixa de entrada: excluir da própria" on public.inbox
  for delete to authenticated using ((select auth.uid()) = user_id);
