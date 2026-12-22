-- Financeiro (#43): lançamentos, orçamento por categoria e metas financeiras.
--
-- Mesmo padrão das outras áreas: o lançamento repete user_id e aponta para a
-- meta por (id, user_id), então o banco garante que os dois são da mesma
-- pessoa e as políticas de RLS ficam simples.
--
-- Valores em reais, numeric(12, 2): nada de ponto flutuante com dinheiro.
-- Categoria é texto livre; orçamento e lançamentos se encontram pelo nome
-- sem diferenciar maiúsculas e espaços nas pontas (lower(btrim(category))).

create type public.transaction_kind as enum ('entrada', 'saida');

-- ---------------------------------------------------------------------------
-- financial_goals: meta com valor e data (reserva, investimento, compra).
-- ---------------------------------------------------------------------------
create table public.financial_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 200),
  target_amount numeric(12, 2) not null check (target_amount > 0),
  -- Até quando quer chegar lá (base do aporte mensal sugerido). Opcional.
  target_date date,
  -- Quanto já tinha guardado antes de registrar aportes no LUNÉ.
  starting_amount numeric(12, 2) not null default 0 check (starting_amount >= 0),
  color text not null default '#F0E4BD' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  position integer not null default 0,
  achieved_at timestamptz,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint financial_goals_id_user_unique unique (id, user_id)
);

comment on table public.financial_goals is 'Metas financeiras. Progresso = starting_amount + aportes (saídas ligadas) − resgates (entradas ligadas).';

create index financial_goals_user_idx on public.financial_goals (user_id, position)
  where archived_at is null;
create unique index financial_goals_name_unique
  on public.financial_goals (user_id, lower(btrim(name)))
  where archived_at is null;

create trigger financial_goals_set_updated_at
  before update on public.financial_goals
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- budgets: limite mensal por categoria (vale para todo mês).
-- ---------------------------------------------------------------------------
create table public.budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  category text not null check (char_length(btrim(category)) between 1 and 60),
  monthly_limit numeric(12, 2) not null check (monthly_limit > 0),
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.budgets is 'Limite de gastos por mês em cada categoria; o gasto vem das saídas com a mesma categoria.';

create unique index budgets_category_unique
  on public.budgets (user_id, lower(btrim(category)));

create trigger budgets_set_updated_at
  before update on public.budgets
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- transactions: cada entrada ou saída.
-- ---------------------------------------------------------------------------
create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind public.transaction_kind not null,
  -- Sempre positivo; o sinal vem de kind.
  amount numeric(12, 2) not null check (amount > 0),
  description text not null check (char_length(btrim(description)) between 1 and 200),
  category text check (char_length(btrim(category)) between 1 and 60),
  occurred_on date not null default current_date,
  notes text check (char_length(notes) <= 2000),
  -- Aporte (saída) ou resgate (entrada) de uma meta. Excluir a meta mantém
  -- o lançamento, só sem a ligação.
  goal_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint transactions_goal_fk foreign key (goal_id, user_id)
    references public.financial_goals (id, user_id) on delete set null (goal_id)
);

comment on table public.transactions is 'Lançamentos: entradas e saídas, com categoria e, se for aporte ou resgate, a meta.';

create index transactions_user_date_idx on public.transactions (user_id, occurred_on desc);
create index transactions_goal_user_idx on public.transactions (goal_id, user_id)
  where goal_id is not null;

create trigger transactions_set_updated_at
  before update on public.transactions
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- RLS: cada pessoa só lê e escreve os próprios dados.
-- ---------------------------------------------------------------------------
alter table public.financial_goals enable row level security;
alter table public.budgets enable row level security;
alter table public.transactions enable row level security;

revoke all on public.financial_goals, public.budgets, public.transactions from anon;

do $$
declare
  t record;
begin
  for t in
    select * from (values
      ('financial_goals', 'Metas financeiras'),
      ('budgets', 'Orçamentos'),
      ('transactions', 'Lançamentos')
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
