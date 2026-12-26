-- Wishlist (#53): coisas que quero comprar, ligadas às finanças.
--
-- O valor guardado vem de uma meta financeira, se o item estiver ligado a uma
-- (aportes e resgates da meta), ou do valor anotado à mão em saved_amount.
-- A ligação com a meta usa (goal_id, user_id), como os lançamentos: o banco
-- garante que os dois são da mesma pessoa.
--
-- "Comprei" passa pela função purchase_wishlist_item: marca o item como
-- comprado e, se a pessoa quiser, lança a saída no Financeiro na mesma
-- transação.

create type public.wishlist_priority as enum ('alta', 'media', 'baixa');

create table public.wishlist_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 200),
  price numeric(12, 2) not null check (price > 0),
  -- Só http(s): o link abre numa aba nova.
  url text check (char_length(url) <= 2000 and url ~* '^https?://[^\s]+$'),
  priority public.wishlist_priority not null default 'media',
  saved_amount numeric(12, 2) not null default 0 check (saved_amount >= 0),
  goal_id uuid,
  notes text check (char_length(notes) <= 2000),
  position integer not null default 0,
  purchased_at timestamptz,
  -- Saída lançada ao comprar (se a pessoa quis lançar).
  transaction_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint wishlist_items_goal_fk foreign key (goal_id, user_id)
    references public.financial_goals (id, user_id) on delete set null (goal_id),
  constraint wishlist_items_transaction_fk foreign key (transaction_id)
    references public.transactions (id) on delete set null
);

comment on table public.wishlist_items is 'Wishlist: preço, link, prioridade e quanto já guardou (à mão ou pela meta ligada).';

create index wishlist_items_user_idx on public.wishlist_items (user_id, purchased_at, position);
create index wishlist_items_goal_idx on public.wishlist_items (goal_id, user_id)
  where goal_id is not null;
create index wishlist_items_transaction_idx on public.wishlist_items (transaction_id)
  where transaction_id is not null;

create trigger wishlist_items_set_updated_at
  before update on public.wishlist_items
  for each row execute function public.set_updated_at();

alter table public.wishlist_items enable row level security;
revoke all on public.wishlist_items from anon;

create policy "Wishlist: ler os próprios" on public.wishlist_items
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Wishlist: criar os próprios" on public.wishlist_items
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Wishlist: alterar os próprios" on public.wishlist_items
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Wishlist: excluir os próprios" on public.wishlist_items
  for delete to authenticated using ((select auth.uid()) = user_id);

-- purchased_at e transaction_id só mudam pelas funções de compra: quem chama
-- não aponta o item para um lançamento qualquer.
revoke insert, update on public.wishlist_items from authenticated;
grant insert (id, name, price, url, priority, saved_amount, goal_id, notes, position)
  on public.wishlist_items to authenticated;
grant update (name, price, url, priority, saved_amount, goal_id, notes, position)
  on public.wishlist_items to authenticated;

-- ---------------------------------------------------------------------------
-- purchase_wishlist_item: marca como comprado e, se p_amount vier, lança a
-- saída no Financeiro (categoria "Compras", na data p_on).
-- Roda com as permissões de quem chama (RLS vale), exceto pela coluna
-- transaction_id, que precisa do dono da tabela: por isso security definer
-- com a checagem de dono feita aqui.
-- ---------------------------------------------------------------------------
create function public.purchase_wishlist_item(
  p_id uuid,
  p_amount numeric default null,
  p_on date default current_date
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item public.wishlist_items;
  v_tx uuid;
begin
  select * into v_item from public.wishlist_items
   where id = p_id and user_id = auth.uid()
   for update;
  if not found then
    raise exception 'Item não encontrado' using errcode = 'no_data_found';
  end if;
  if v_item.purchased_at is not null then
    raise exception 'Item já comprado' using errcode = 'check_violation';
  end if;

  if p_amount is not null then
    insert into public.transactions (user_id, kind, amount, description, category, occurred_on)
    values (v_item.user_id, 'saida', p_amount, v_item.name, 'Compras', coalesce(p_on, current_date))
    returning id into v_tx;
  end if;

  update public.wishlist_items
     set purchased_at = now(), transaction_id = v_tx
   where id = p_id;
  return v_tx;
end $$;

revoke all on function public.purchase_wishlist_item(uuid, numeric, date) from public, anon;
grant execute on function public.purchase_wishlist_item(uuid, numeric, date) to authenticated;

-- ---------------------------------------------------------------------------
-- undo_wishlist_purchase: volta o item para a wishlist e apaga a saída que a
-- compra lançou (se lançou).
-- ---------------------------------------------------------------------------
create function public.undo_wishlist_purchase(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item public.wishlist_items;
begin
  select * into v_item from public.wishlist_items
   where id = p_id and user_id = auth.uid()
   for update;
  if not found then
    raise exception 'Item não encontrado' using errcode = 'no_data_found';
  end if;

  update public.wishlist_items
     set purchased_at = null, transaction_id = null
   where id = p_id;
  if v_item.transaction_id is not null then
    delete from public.transactions
     where id = v_item.transaction_id and user_id = v_item.user_id;
  end if;
end $$;

revoke all on function public.undo_wishlist_purchase(uuid) from public, anon;
grant execute on function public.undo_wishlist_purchase(uuid) to authenticated;
