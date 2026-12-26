-- Contas bancárias: saldo por conta e transferências entre elas.
--
-- O saldo não fica guardado: é o valor informado no dia do cadastro mais tudo
-- que entrou e saiu da conta desde então. Guardar num cofrinho ou numa meta é
-- uma saída da conta; retirar é uma entrada. Lançamentos sem conta não mexem
-- em saldo nenhum.

-- ---------------------------------------------------------------------------
-- bank_accounts
-- ---------------------------------------------------------------------------
create table public.bank_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 100),
  -- Pode ser negativo (cheque especial).
  starting_amount numeric(12, 2) not null default 0,
  -- Movimentos antes deste dia já estão no valor inicial.
  starting_on date not null default current_date,
  -- A conta usada quando nenhuma é escolhida.
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint bank_accounts_id_user_unique unique (id, user_id)
);

comment on table public.bank_accounts is 'Contas, carteiras e dinheiro. O saldo vem de account_balances.';

create unique index bank_accounts_name_unique
  on public.bank_accounts (user_id, lower(btrim(name)));
create unique index bank_accounts_default_unique
  on public.bank_accounts (user_id) where is_default;

create trigger bank_accounts_set_updated_at
  before update on public.bank_accounts
  for each row execute function public.set_updated_at();

-- Só uma conta principal por pessoa; a primeira conta já nasce principal.
create function public.keep_one_default_account()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.is_default then
    update public.bank_accounts set is_default = false
     where user_id = new.user_id and id <> new.id and is_default;
  elsif tg_op = 'INSERT' and not exists (
    select 1 from public.bank_accounts where user_id = new.user_id and is_default
  ) then
    new.is_default := true;
  end if;
  return new;
end;
$$;

create trigger bank_accounts_one_default
  before insert or update of is_default on public.bank_accounts
  for each row execute function public.keep_one_default_account();

-- Excluir a conta principal passa o papel para a mais antiga que sobrou.
create function public.promote_default_account()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  update public.bank_accounts set is_default = true
   where id = (
     select id from public.bank_accounts
      where user_id = old.user_id order by created_at, id limit 1
   );
  return null;
end;
$$;

create trigger bank_accounts_promote_default
  after delete on public.bank_accounts
  for each row when (old.is_default)
  execute function public.promote_default_account();

create function public.default_account_id()
returns uuid
language sql
stable
security invoker
set search_path = ''
as $$
  select id from public.bank_accounts
   where user_id = (select auth.uid()) and is_default;
$$;

-- ---------------------------------------------------------------------------
-- transactions: de qual conta saiu, ou em qual entrou.
-- ---------------------------------------------------------------------------
alter table public.transactions
  add column account_id uuid,
  -- Excluir a conta mantém o lançamento.
  add constraint transactions_account_fk foreign key (account_id, user_id)
    references public.bank_accounts (id, user_id) on delete set null (account_id);

-- Quem não informa a conta (concluir na agenda, compra da wishlist) usa a
-- principal; informar null deixa sem conta. Separado do add column para os
-- lançamentos que já existem continuarem sem conta.
alter table public.transactions
  alter column account_id set default public.default_account_id();

create index transactions_account_user_idx on public.transactions (account_id, user_id)
  where account_id is not null;

grant update (account_id) on public.transactions to authenticated;

-- ---------------------------------------------------------------------------
-- account_transfers: não são lançamentos, então não contam como entrada nem saída.
-- ---------------------------------------------------------------------------
create table public.account_transfers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- Vazio só quando a conta foi excluída: o saldo da outra não muda.
  from_account_id uuid,
  to_account_id uuid,
  amount numeric(12, 2) not null check (amount > 0),
  occurred_on date not null default current_date,
  notes text check (char_length(notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint account_transfers_distinct check (from_account_id <> to_account_id),
  constraint account_transfers_from_fk foreign key (from_account_id, user_id)
    references public.bank_accounts (id, user_id) on delete set null (from_account_id),
  constraint account_transfers_to_fk foreign key (to_account_id, user_id)
    references public.bank_accounts (id, user_id) on delete set null (to_account_id)
);

create index account_transfers_user_idx on public.account_transfers (user_id, occurred_on);
create index account_transfers_from_idx on public.account_transfers (from_account_id, user_id);
create index account_transfers_to_idx on public.account_transfers (to_account_id, user_id);

create trigger account_transfers_set_updated_at
  before update on public.account_transfers
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.bank_accounts enable row level security;
alter table public.account_transfers enable row level security;
revoke all on public.bank_accounts, public.account_transfers from anon;

create policy "Contas bancárias: ler as próprias" on public.bank_accounts
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Contas bancárias: criar as próprias" on public.bank_accounts
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Contas bancárias: alterar as próprias" on public.bank_accounts
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Contas bancárias: excluir as próprias" on public.bank_accounts
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy "Transferências: ler as próprias" on public.account_transfers
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Transferências: criar as próprias" on public.account_transfers
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Transferências: alterar as próprias" on public.account_transfers
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Transferências: excluir as próprias" on public.account_transfers
  for delete to authenticated using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- Saldo de cada conta até o dia informado (o "hoje" da pessoa).
-- ---------------------------------------------------------------------------
create function public.account_balances(p_until date)
returns table (account_id uuid, balance numeric)
language sql
stable
security invoker
set search_path = ''
as $$
  select a.id,
    a.starting_amount
    + coalesce((
        select sum(case when t.kind = 'entrada' then t.amount else -t.amount end)
          from public.transactions t
         where t.account_id = a.id and t.occurred_on between a.starting_on and p_until
      ), 0)
    + coalesce((
        select sum(x.amount) from public.account_transfers x
         where x.to_account_id = a.id and x.occurred_on between a.starting_on and p_until
      ), 0)
    - coalesce((
        select sum(x.amount) from public.account_transfers x
         where x.from_account_id = a.id and x.occurred_on between a.starting_on and p_until
      ), 0)
    from public.bank_accounts a;
$$;

revoke execute on function public.default_account_id, public.account_balances from public, anon;
grant execute on function public.default_account_id, public.account_balances to authenticated;
