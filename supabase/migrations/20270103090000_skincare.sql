-- Skincare (#51): rotinas da manhã e da noite, produtos com validade e a
-- base da lista de compras (a tela completa da lista vem na #52).
--
-- Validade efetiva de um produto = a mais cedo entre a data impressa
-- (expires_on) e a abertura + o prazo depois de aberto (pao_months, o
-- símbolo do potinho "12M"). O app calcula o alerta; o banco só guarda.

create type public.skincare_routine as enum ('manha', 'noite');

-- ---------------------------------------------------------------------------
-- skincare_products
-- ---------------------------------------------------------------------------
create table public.skincare_products (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  brand text check (char_length(btrim(brand)) between 1 and 80),
  opened_on date,
  -- Meses de uso depois de aberto (o "12M" da embalagem).
  pao_months smallint check (pao_months between 1 and 60),
  -- Validade impressa na embalagem.
  expires_on date,
  -- Marcado à mão quando está no fim.
  running_low boolean not null default false,
  -- Acabou: sai da lista de produtos em uso, mas fica no histórico.
  finished_on date,
  notes text check (char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint skincare_products_id_user_unique unique (id, user_id),
  constraint skincare_products_opened_before_finish check (
    finished_on is null or opened_on is null or finished_on >= opened_on
  )
);

comment on table public.skincare_products is 'Produtos de skincare: abertura, prazo depois de aberto, validade e se está acabando.';

create index skincare_products_user_idx on public.skincare_products (user_id)
  where finished_on is null;

create trigger skincare_products_set_updated_at
  before update on public.skincare_products
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- skincare_steps: os passos de cada rotina, em ordem.
-- ---------------------------------------------------------------------------
create table public.skincare_steps (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  routine public.skincare_routine not null,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  -- Produto usado no passo. Tirar o produto mantém o passo.
  product_id uuid,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint skincare_steps_id_user_unique unique (id, user_id),
  constraint skincare_steps_product_fk foreign key (product_id, user_id)
    references public.skincare_products (id, user_id) on delete set null (product_id)
);

comment on table public.skincare_steps is 'Passos das rotinas da manhã e da noite (limpeza, sérum, protetor…).';

create index skincare_steps_user_routine_idx on public.skincare_steps (user_id, routine, position);
create index skincare_steps_product_idx on public.skincare_steps (product_id, user_id)
  where product_id is not null;

create trigger skincare_steps_set_updated_at
  before update on public.skincare_steps
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- skincare_checks: passo feito no dia.
-- ---------------------------------------------------------------------------
create table public.skincare_checks (
  step_id uuid not null,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day date not null,
  created_at timestamptz not null default now(),

  primary key (step_id, day),
  constraint skincare_checks_step_fk foreign key (step_id, user_id)
    references public.skincare_steps (id, user_id) on delete cascade
);

comment on table public.skincare_checks is 'Passos marcados como feitos, um por passo e dia.';

create index skincare_checks_user_day_idx on public.skincare_checks (user_id, day);

-- ---------------------------------------------------------------------------
-- shopping_items: lista de compras (base; a tela completa vem na #52).
-- ---------------------------------------------------------------------------
create table public.shopping_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 200),
  quantity text check (char_length(btrim(quantity)) between 1 and 40),
  category text check (char_length(btrim(category)) between 1 and 60),
  -- Comprado: some da lista pendente.
  checked_at timestamptz,
  -- Veio de um produto de skincare que está acabando ou vencendo.
  skincare_product_id uuid,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint shopping_items_skincare_fk foreign key (skincare_product_id, user_id)
    references public.skincare_products (id, user_id) on delete set null (skincare_product_id)
);

comment on table public.shopping_items is 'Lista de compras. skincare_product_id liga ao produto que precisa repor.';

create index shopping_items_user_idx on public.shopping_items (user_id, position)
  where checked_at is null;
-- O mesmo produto não entra duas vezes na lista pendente.
create unique index shopping_items_skincare_pending_unique
  on public.shopping_items (user_id, skincare_product_id)
  where skincare_product_id is not null and checked_at is null;
create index shopping_items_skincare_idx on public.shopping_items (skincare_product_id, user_id)
  where skincare_product_id is not null;

create trigger shopping_items_set_updated_at
  before update on public.shopping_items
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- RLS: cada pessoa só lê e escreve os próprios dados.
-- ---------------------------------------------------------------------------
alter table public.skincare_products enable row level security;
alter table public.skincare_steps enable row level security;
alter table public.skincare_checks enable row level security;
alter table public.shopping_items enable row level security;

revoke all on public.skincare_products, public.skincare_steps, public.skincare_checks,
  public.shopping_items from anon;

do $$
declare
  t record;
begin
  for t in
    select * from (values
      ('skincare_products', 'Produtos de skincare'),
      ('skincare_steps', 'Passos de skincare'),
      ('skincare_checks', 'Passos feitos'),
      ('shopping_items', 'Lista de compras')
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
revoke update on public.skincare_checks from authenticated;
