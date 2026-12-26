-- Dieta (#48): plano de refeições por horário, checklist do dia e água.
--
-- Mesmo padrão das outras áreas: a marcação repete user_id e aponta para a
-- refeição por (id, user_id), então o banco garante que as duas são da mesma
-- pessoa e as políticas de RLS ficam simples.
--
-- Água fica num total por dia (ml), alterado pela função add_water: tocar
-- várias vezes seguidas no "+ copo" soma no banco, sem corrida entre abas.

-- ---------------------------------------------------------------------------
-- meals: o plano do dia (vale para todos os dias).
-- ---------------------------------------------------------------------------
create table public.meals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  at_time time not null,
  notes text check (char_length(notes) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint meals_id_user_unique unique (id, user_id)
);

comment on table public.meals is 'Plano de refeições: nome e horário, repetido todo dia.';

create index meals_user_time_idx on public.meals (user_id, at_time);

create trigger meals_set_updated_at
  before update on public.meals
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- meal_checks: refeição feita no dia.
-- ---------------------------------------------------------------------------
create table public.meal_checks (
  meal_id uuid not null,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day date not null,
  created_at timestamptz not null default now(),

  primary key (meal_id, day),
  constraint meal_checks_meal_fk foreign key (meal_id, user_id)
    references public.meals (id, user_id) on delete cascade
);

comment on table public.meal_checks is 'Refeições marcadas como feitas, uma linha por refeição e dia.';

create index meal_checks_user_day_idx on public.meal_checks (user_id, day);

-- ---------------------------------------------------------------------------
-- diet_settings: meta de água e tamanho do copo.
-- ---------------------------------------------------------------------------
create table public.diet_settings (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  water_goal_ml integer not null default 2000 check (water_goal_ml between 250 and 10000),
  glass_ml integer not null default 250 check (glass_ml between 50 and 2000),
  updated_at timestamptz not null default now()
);

comment on table public.diet_settings is 'Preferências da dieta: meta diária de água e tamanho do copo.';

create trigger diet_settings_set_updated_at
  before update on public.diet_settings
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- water_days: quanto bebeu em cada dia, com a meta que valia no dia.
-- ---------------------------------------------------------------------------
create table public.water_days (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day date not null,
  ml integer not null default 0 check (ml between 0 and 20000),
  goal_ml integer not null check (goal_ml between 250 and 10000),
  updated_at timestamptz not null default now(),

  primary key (user_id, day)
);

comment on table public.water_days is 'Água por dia. goal_ml guarda a meta do dia, para o histórico não mudar quando a meta muda.';

create trigger water_days_set_updated_at
  before update on public.water_days
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- RLS: cada pessoa só lê e escreve os próprios dados.
-- ---------------------------------------------------------------------------
alter table public.meals enable row level security;
alter table public.meal_checks enable row level security;
alter table public.diet_settings enable row level security;
alter table public.water_days enable row level security;

revoke all on public.meals, public.meal_checks, public.diet_settings, public.water_days from anon;

do $$
declare
  t record;
begin
  for t in
    select * from (values
      ('meals', 'Refeições'),
      ('meal_checks', 'Refeições feitas'),
      ('diet_settings', 'Preferências da dieta'),
      ('water_days', 'Água')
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

-- Marcação não se edita: desmarcar é excluir.
revoke update on public.meal_checks from authenticated;

-- ---------------------------------------------------------------------------
-- add_water: soma (ou tira, com delta negativo) água no dia, sem passar de
-- 0 a 20 litros. Atualiza a meta do dia para a meta atual. Roda com as
-- permissões de quem chama, então o RLS vale.
-- ---------------------------------------------------------------------------
create function public.add_water(p_day date, p_delta_ml integer)
returns public.water_days
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_goal integer;
  v_row public.water_days;
begin
  if p_delta_ml is null or abs(p_delta_ml) > 5000 then
    raise exception 'Quantidade de água inválida' using errcode = '22023';
  end if;

  select s.water_goal_ml into v_goal
    from public.diet_settings s
   where s.user_id = (select auth.uid());

  insert into public.water_days (day, ml, goal_ml)
  values (p_day, greatest(0, least(20000, p_delta_ml)), coalesce(v_goal, 2000))
  on conflict (user_id, day) do update
    set ml = greatest(0, least(20000, public.water_days.ml + p_delta_ml)),
        goal_ml = excluded.goal_ml
  returning * into v_row;

  return v_row;
end;
$$;

revoke execute on function public.add_water(date, integer) from public, anon;
grant execute on function public.add_water(date, integer) to authenticated;
