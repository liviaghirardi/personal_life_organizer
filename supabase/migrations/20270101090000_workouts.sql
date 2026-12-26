-- Treino (#49): plano por dia da semana e registro de séries.
--
-- O exercício do plano tem dia da semana (0 = segunda ... 6 = domingo, como
-- weekdayIndex no app). A série registrada aponta para o exercício por
-- (id, user_id) e guarda o nome dele: mudar ou tirar o exercício do plano não
-- apaga o histórico, e a comparação com a semana anterior continua funcionando.

-- ---------------------------------------------------------------------------
-- workout_exercises: o plano semanal.
-- ---------------------------------------------------------------------------
create table public.workout_exercises (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  -- Meta do plano, só para orientar: "3 séries de 8 a 12".
  target_sets smallint check (target_sets between 1 and 20),
  target_reps text check (char_length(btrim(target_reps)) between 1 and 20),
  notes text check (char_length(notes) <= 500),
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint workout_exercises_id_user_unique unique (id, user_id)
);

comment on table public.workout_exercises is 'Plano de treino: exercícios de cada dia da semana (0 = segunda).';

create index workout_exercises_user_day_idx on public.workout_exercises (user_id, weekday, position);

create trigger workout_exercises_set_updated_at
  before update on public.workout_exercises
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- workout_sets: cada série feita.
-- ---------------------------------------------------------------------------
create table public.workout_sets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- Tirar o exercício do plano mantém a série, só sem a ligação.
  exercise_id uuid,
  exercise_name text not null check (char_length(btrim(exercise_name)) between 1 and 80),
  done_on date not null default current_date,
  reps smallint not null check (reps between 1 and 1000),
  -- Sem carga = peso do corpo.
  load_kg numeric(6, 2) check (load_kg >= 0 and load_kg <= 2000),
  created_at timestamptz not null default now(),

  constraint workout_sets_exercise_fk foreign key (exercise_id, user_id)
    references public.workout_exercises (id, user_id) on delete set null (exercise_id)
);

comment on table public.workout_sets is 'Séries registradas: repetições e carga (kg), com o nome do exercício guardado para o histórico.';

create index workout_sets_user_day_idx on public.workout_sets (user_id, done_on);
create index workout_sets_exercise_user_idx on public.workout_sets (exercise_id, user_id)
  where exercise_id is not null;

-- ---------------------------------------------------------------------------
-- RLS: cada pessoa só lê e escreve os próprios dados.
-- ---------------------------------------------------------------------------
alter table public.workout_exercises enable row level security;
alter table public.workout_sets enable row level security;

revoke all on public.workout_exercises, public.workout_sets from anon;

do $$
declare
  t record;
begin
  for t in
    select * from (values
      ('workout_exercises', 'Exercícios do plano'),
      ('workout_sets', 'Séries')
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

-- Série se corrige excluindo e registrando de novo; só reps e carga mudam.
revoke update on public.workout_sets from authenticated;
grant update (reps, load_kg) on public.workout_sets to authenticated;

-- Renomear o exercício no plano atualiza o nome nas séries dele. Roda como
-- dona da função porque exercise_name não é editável por quem usa o app; o
-- where limita às séries do próprio exercício, que a pessoa já pôde alterar.
create function public.rename_workout_sets()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.workout_sets
     set exercise_name = new.name
   where exercise_id = new.id and user_id = new.user_id;
  return null;
end;
$$;

create trigger workout_exercises_rename_sets
  after update of name on public.workout_exercises
  for each row
  when (old.name is distinct from new.name)
  execute function public.rename_workout_sets();
