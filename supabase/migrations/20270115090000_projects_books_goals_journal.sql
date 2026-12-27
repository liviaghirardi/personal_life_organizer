-- Fase 6 (#61): projetos pessoais, biblioteca, metas e diário.
--
-- Mesmo padrão dos outros módulos: cada tabela filha repete user_id e aponta
-- para o pai por (id, user_id), então o banco garante que tudo é da mesma
-- pessoa e as políticas de RLS ficam simples.

-- ---------------------------------------------------------------------------
-- projects
-- ---------------------------------------------------------------------------
create type public.project_status as enum ('ideia', 'em_andamento', 'pausado', 'concluido');

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 200),
  description text check (char_length(description) <= 5000),
  status public.project_status not null default 'ideia',
  tags text[] not null default '{}' check (
    cardinality(tags) <= 10
    and array_position(tags, null) is null
    and '' <> all (tags)
    and char_length(array_to_string(tags, '')) <= 300
  ),
  -- Previsão, sem cobrança. Opcional.
  target_date date,
  completed_on date,
  -- Ordem dentro da coluna do quadro.
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint projects_id_user_unique unique (id, user_id),
  constraint projects_completed_status check (completed_on is null or status = 'concluido')
);

comment on table public.projects is 'Projetos pessoais, da ideia à conclusão. O progresso vem de project_tasks.';

create index projects_user_idx on public.projects (user_id, status, position);

create trigger projects_set_updated_at
  before update on public.projects
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- project_tasks: a tarefa mora no projeto; quando ganha data, aponta também
-- para um item da agenda.
-- ---------------------------------------------------------------------------
create table public.project_tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project_id uuid not null,
  title text not null check (char_length(btrim(title)) between 1 and 300),
  done_on date,
  item_id uuid,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint project_tasks_item_unique unique (item_id),
  constraint project_tasks_project_fk foreign key (project_id, user_id)
    references public.projects (id, user_id) on delete cascade,
  -- Excluir o item na agenda só tira a data: a tarefa continua no projeto.
  constraint project_tasks_item_fk foreign key (item_id, user_id)
    references public.items (id, user_id) on delete set null (item_id)
);

comment on table public.project_tasks is 'Tarefas de um projeto; as que têm data são também um item da agenda (item_id).';

create index project_tasks_project_idx on public.project_tasks (project_id, user_id, position);
create index project_tasks_item_user_idx on public.project_tasks (item_id, user_id)
  where item_id is not null;
create index project_tasks_user_idx on public.project_tasks (user_id);

create trigger project_tasks_set_updated_at
  before update on public.project_tasks
  for each row execute function public.set_updated_at();

-- Excluir a tarefa (ou o projeto) tira o item da agenda.
create function public.delete_project_task_item()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  delete from public.items where id = old.item_id;
  return null;
end;
$$;

create trigger project_tasks_delete_item
  after delete on public.project_tasks
  for each row when (old.item_id is not null)
  execute function public.delete_project_task_item();

-- ---------------------------------------------------------------------------
-- books
-- ---------------------------------------------------------------------------
create type public.book_status as enum ('quero_ler', 'lendo', 'lido');

create table public.books (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 300),
  author text check (char_length(author) <= 200),
  status public.book_status not null default 'quero_ler',
  -- Vazio para quem acompanha só por porcentagem.
  total_pages integer check (total_pages between 1 and 100000),
  -- Cor da capa, em hexadecimal (#RRGGBB).
  color text not null default '#E7C7CE' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  rating smallint check (rating between 1 and 5),
  notes text check (char_length(notes) <= 20000),
  started_on date,
  -- Conta na meta de livros do ano. Um livro lido pode não ter a data.
  finished_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint books_id_user_unique unique (id, user_id),
  constraint books_finished_status check (finished_on is null or status = 'lido'),
  constraint books_finished_after_start check (finished_on >= started_on)
);

comment on table public.books is 'Biblioteca: quero ler, lendo e lidos. O progresso é o último reading_logs.';

create index books_user_idx on public.books (user_id, status);
create index books_user_finished_idx on public.books (user_id, finished_on)
  where finished_on is not null;

create trigger books_set_updated_at
  before update on public.books
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- reading_logs: até onde a leitura chegou em cada dia (página ou
-- porcentagem), uma anotação, ou os dois.
-- ---------------------------------------------------------------------------
create table public.reading_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  book_id uuid not null,
  read_on date not null default current_date,
  page integer check (page between 0 and 100000),
  percent numeric(5, 2) check (percent between 0 and 100),
  note text check (char_length(btrim(note)) between 1 and 5000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint reading_logs_one_progress check (num_nonnulls(page, percent) <= 1),
  constraint reading_logs_not_empty check (num_nonnulls(page, percent, note) >= 1),
  constraint reading_logs_book_fk foreign key (book_id, user_id)
    references public.books (id, user_id) on delete cascade
);

comment on table public.reading_logs is 'Registros de leitura: página ou porcentagem em que parou, com anotação opcional.';

create index reading_logs_book_idx on public.reading_logs (book_id, user_id, read_on desc);
create index reading_logs_user_idx on public.reading_logs (user_id, read_on);

create trigger reading_logs_set_updated_at
  before update on public.reading_logs
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- goals: metas do ano e do mês.
-- ---------------------------------------------------------------------------
create type public.goal_period as enum ('ano', 'mes');
-- De onde vem o progresso: check-ins, um hábito, uma meta financeira ou os
-- livros lidos no período.
create type public.goal_source as enum ('manual', 'habito', 'financeiro', 'leitura');

create table public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  description text check (char_length(description) <= 5000),
  area public.item_area not null default 'metas',
  period public.goal_period not null,
  -- Primeiro dia do período: 1º de janeiro ou dia 1 do mês.
  period_start date not null,
  -- A meta do ano que esta meta do mês ajuda a alcançar.
  parent_id uuid,
  -- Vazio = meta de sim ou não ("Entregar o projeto").
  target_value numeric(12, 2) check (target_value > 0),
  unit text check (char_length(btrim(unit)) between 1 and 30),
  source public.goal_source not null default 'manual',
  habit_item_id uuid,
  financial_goal_id uuid,
  achieved_on date,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint goals_id_user_unique unique (id, user_id),
  constraint goals_period_start_valid check (
    extract(day from period_start) = 1
    and (period = 'mes' or extract(month from period_start) = 1)
  ),
  constraint goals_parent_of_month check (parent_id is null or period = 'mes'),
  -- A origem pode ficar sem ligação: é o que sobra quando o hábito ou a meta
  -- financeira é excluída.
  constraint goals_habit_source check (habit_item_id is null or source = 'habito'),
  constraint goals_financial_source check (financial_goal_id is null or source = 'financeiro'),
  constraint goals_parent_fk foreign key (parent_id, user_id)
    references public.goals (id, user_id) on delete set null (parent_id),
  constraint goals_habit_fk foreign key (habit_item_id, user_id)
    references public.items (id, user_id) on delete set null (habit_item_id),
  constraint goals_financial_fk foreign key (financial_goal_id, user_id)
    references public.financial_goals (id, user_id) on delete set null (financial_goal_id)
);

comment on table public.goals is 'Metas do ano e do mês; a do mês pode fazer parte de uma do ano (parent_id).';

create index goals_user_idx on public.goals (user_id, period, period_start, position);
create index goals_parent_idx on public.goals (parent_id, user_id) where parent_id is not null;
create index goals_habit_idx on public.goals (habit_item_id, user_id)
  where habit_item_id is not null;
create index goals_financial_idx on public.goals (financial_goal_id, user_id)
  where financial_goal_id is not null;

create trigger goals_set_updated_at
  before update on public.goals
  for each row execute function public.set_updated_at();

-- A meta do mês só entra numa meta do mesmo ano, e uma meta com metas do mês
-- ligadas não muda de período.
create function public.check_goal_parent()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.parent_id is not null and not exists (
    select 1 from public.goals g
     where g.id = new.parent_id and g.user_id = new.user_id and g.period = 'ano'
       and g.period_start = date_trunc('year', new.period_start::timestamp)::date
  ) then
    raise exception 'A meta do mês precisa fazer parte de uma meta do mesmo ano'
      using errcode = 'check_violation';
  end if;
  if tg_op = 'UPDATE'
     and (new.period, new.period_start) is distinct from (old.period, old.period_start)
     and exists (select 1 from public.goals g where g.parent_id = new.id) then
    raise exception 'Esta meta tem metas do mês ligadas a ela'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger goals_check_parent
  before insert or update of parent_id, period, period_start on public.goals
  for each row execute function public.check_goal_parent();

-- ---------------------------------------------------------------------------
-- goal_checkins
-- ---------------------------------------------------------------------------
create table public.goal_checkins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  goal_id uuid not null,
  checked_on date not null default current_date,
  -- Total alcançado até aqui (não o quanto avançou desde o último).
  value numeric(12, 2) check (value >= 0),
  note text check (char_length(btrim(note)) between 1 and 5000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint goal_checkins_not_empty check (num_nonnulls(value, note) >= 1),
  constraint goal_checkins_goal_fk foreign key (goal_id, user_id)
    references public.goals (id, user_id) on delete cascade
);

comment on table public.goal_checkins is 'Check-ins de uma meta: total alcançado até o dia, com anotação opcional.';

create index goal_checkins_goal_idx on public.goal_checkins (goal_id, user_id, checked_on desc);
create index goal_checkins_user_idx on public.goal_checkins (user_id);

create trigger goal_checkins_set_updated_at
  before update on public.goal_checkins
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- journal_entries: um dia pode ter vários registros.
-- ---------------------------------------------------------------------------
create table public.journal_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  entry_date date not null default current_date,
  title text not null default '' check (char_length(title) <= 300),
  -- Documento do Tiptap e o texto puro dele, como em notebook_pages.
  content jsonb not null default '{"type":"doc","content":[]}'::jsonb
    check (jsonb_typeof(content) = 'object' and octet_length(content::text) <= 2000000),
  content_text text not null default '' check (char_length(content_text) <= 500000),
  is_important boolean not null default false,
  tags text[] not null default '{}' check (
    cardinality(tags) <= 10
    and array_position(tags, null) is null
    and '' <> all (tags)
    and char_length(array_to_string(tags, '')) <= 300
  ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  search tsvector generated always as (
    setweight(to_tsvector('public.pt_sem_acento'::regconfig, title), 'A')
    || setweight(to_tsvector('public.pt_sem_acento'::regconfig, content_text), 'B')
  ) stored
);

comment on table public.journal_entries is 'Diário pessoal: documento Tiptap, texto puro para a busca e momentos importantes.';

create index journal_entries_user_date_idx on public.journal_entries (user_id, entry_date desc);
create index journal_entries_search_idx on public.journal_entries using gin (search);

create trigger journal_entries_set_updated_at
  before update on public.journal_entries
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- RLS: cada pessoa só lê e escreve os próprios dados.
-- ---------------------------------------------------------------------------
alter table public.projects enable row level security;
alter table public.project_tasks enable row level security;
alter table public.books enable row level security;
alter table public.reading_logs enable row level security;
alter table public.goals enable row level security;
alter table public.goal_checkins enable row level security;
alter table public.journal_entries enable row level security;
revoke all on public.projects, public.project_tasks, public.books, public.reading_logs,
  public.goals, public.goal_checkins, public.journal_entries from anon;

create policy "Projetos: ler os próprios" on public.projects
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Projetos: criar os próprios" on public.projects
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Projetos: alterar os próprios" on public.projects
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Projetos: excluir os próprios" on public.projects
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy "Tarefas do projeto: ler as próprias" on public.project_tasks
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Tarefas do projeto: criar as próprias" on public.project_tasks
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Tarefas do projeto: alterar as próprias" on public.project_tasks
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Tarefas do projeto: excluir as próprias" on public.project_tasks
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy "Livros: ler os próprios" on public.books
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Livros: criar os próprios" on public.books
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Livros: alterar os próprios" on public.books
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Livros: excluir os próprios" on public.books
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy "Leituras: ler as próprias" on public.reading_logs
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Leituras: criar as próprias" on public.reading_logs
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Leituras: alterar as próprias" on public.reading_logs
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Leituras: excluir as próprias" on public.reading_logs
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy "Metas: ler as próprias" on public.goals
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Metas: criar as próprias" on public.goals
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Metas: alterar as próprias" on public.goals
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Metas: excluir as próprias" on public.goals
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy "Check-ins: ler os próprios" on public.goal_checkins
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Check-ins: criar os próprios" on public.goal_checkins
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Check-ins: alterar os próprios" on public.goal_checkins
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Check-ins: excluir os próprios" on public.goal_checkins
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy "Diário: ler os próprios" on public.journal_entries
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Diário: criar os próprios" on public.journal_entries
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Diário: alterar os próprios" on public.journal_entries
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Diário: excluir os próprios" on public.journal_entries
  for delete to authenticated using ((select auth.uid()) = user_id);
