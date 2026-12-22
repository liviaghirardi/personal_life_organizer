-- Cursos e inglês (#41): cursos livres e idiomas com meta semanal (em minutos
-- ou em lições) e o registro de cada prática.
--
-- Mesmo padrão das outras áreas de estudo: o registro repete user_id e aponta
-- para o curso por (id, user_id), então o banco garante que os dois são da
-- mesma pessoa e as políticas de RLS ficam simples.

create type public.practice_kind as enum ('idioma', 'curso');
create type public.practice_goal_unit as enum ('minutos', 'licoes');

-- ---------------------------------------------------------------------------
-- practice_courses: o curso ou idioma e a meta da semana.
-- ---------------------------------------------------------------------------
create table public.practice_courses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 200),
  kind public.practice_kind not null default 'curso',
  -- Onde estuda (ex.: "Duolingo", "Alura", "aula particular").
  platform text check (char_length(platform) <= 200),
  color text not null default '#E9DDF0' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  goal_unit public.practice_goal_unit not null default 'minutos',
  -- Meta por semana (segunda a domingo), na unidade acima. Até 7 dias × 24 h.
  weekly_goal integer not null check (weekly_goal between 1 and 10080),
  position integer not null default 0,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint practice_courses_id_user_unique unique (id, user_id)
);

comment on table public.practice_courses is 'Cursos livres e idiomas, com meta semanal em minutos ou lições.';

create index practice_courses_user_idx on public.practice_courses (user_id, position)
  where archived_at is null;
create unique index practice_courses_name_unique
  on public.practice_courses (user_id, lower(btrim(name)))
  where archived_at is null;

create trigger practice_courses_set_updated_at
  before update on public.practice_courses
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- practice_logs: cada prática registrada (data, tempo e/ou lições, o que fez).
-- ---------------------------------------------------------------------------
create table public.practice_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  course_id uuid not null,
  practiced_on date not null default current_date,
  minutes integer check (minutes between 1 and 1440),
  lessons integer check (lessons between 1 and 200),
  -- O que fez (ex.: "Unidade 4 do Duolingo", "episódio de podcast").
  note text check (char_length(note) <= 500),
  created_at timestamptz not null default now(),

  constraint practice_logs_amount check (minutes is not null or lessons is not null),
  constraint practice_logs_course_fk foreign key (course_id, user_id)
    references public.practice_courses (id, user_id) on delete cascade
);

comment on table public.practice_logs is 'Registro de prática de um curso ou idioma: data, minutos, lições e nota.';

-- Progresso da semana de todos os cursos e histórico de cada um.
create index practice_logs_user_day_idx on public.practice_logs (user_id, practiced_on desc);
create index practice_logs_course_idx on public.practice_logs (course_id, user_id, practiced_on desc);

-- ---------------------------------------------------------------------------
-- RLS: cada pessoa só lê e escreve os próprios dados.
-- ---------------------------------------------------------------------------
alter table public.practice_courses enable row level security;
alter table public.practice_logs enable row level security;

revoke all on public.practice_courses, public.practice_logs from anon;

do $$
declare
  t record;
begin
  for t in
    select * from (values
      ('practice_courses', 'Cursos e idiomas'),
      ('practice_logs', 'Registros de prática')
    ) as v (tbl, label)
  loop
    execute format(
      'create policy %I on public.%I for select to authenticated using ((select auth.uid()) = user_id)',
      t.label || ': ler os próprios', t.tbl);
    execute format(
      'create policy %I on public.%I for insert to authenticated with check ((select auth.uid()) = user_id)',
      t.label || ': criar os próprios', t.tbl);
    execute format(
      'create policy %I on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)',
      t.label || ': alterar os próprios', t.tbl);
    execute format(
      'create policy %I on public.%I for delete to authenticated using ((select auth.uid()) = user_id)',
      t.label || ': excluir os próprios', t.tbl);
  end loop;
end $$;

-- Um registro não troca de dona nem de data de criação.
revoke update on public.practice_logs from authenticated;
grant update (course_id, practiced_on, minutes, lessons, note) on public.practice_logs to authenticated;
