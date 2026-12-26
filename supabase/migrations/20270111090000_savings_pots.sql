-- Reservas: dinheiro guardado não é gasto.
--
-- Um cofrinho (savings_pots) é só um lugar com nome para separar dinheiro, sem
-- valor-alvo nem data: isso é papel das metas (financial_goals).
--
-- Guardar e retirar continuam sendo lançamentos: guardar é kind 'saida' e
-- retirar é 'entrada', do ponto de vista do dinheiro do dia a dia. O que muda
-- é is_reserve: com ele, o lançamento fica fora dos totais de entradas e
-- saídas e do orçamento, e soma em Reservas.

-- ---------------------------------------------------------------------------
-- savings_pots
-- ---------------------------------------------------------------------------
create table public.savings_pots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 200),
  -- Quanto já tinha guardado antes de começar a registrar no LUNÉ.
  starting_amount numeric(12, 2) not null default 0 check (starting_amount >= 0),
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint savings_pots_id_user_unique unique (id, user_id)
);

comment on table public.savings_pots is 'Cofrinhos. Guardado = starting_amount + guardados (saídas ligadas) − retirados (entradas ligadas).';

create index savings_pots_user_idx on public.savings_pots (user_id, position);
create unique index savings_pots_name_unique
  on public.savings_pots (user_id, lower(btrim(name)));

create trigger savings_pots_set_updated_at
  before update on public.savings_pots
  for each row execute function public.set_updated_at();

alter table public.savings_pots enable row level security;
revoke all on public.savings_pots from anon;

create policy "Cofrinhos: ler os próprios" on public.savings_pots
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Cofrinhos: criar os próprios" on public.savings_pots
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Cofrinhos: alterar os próprios" on public.savings_pots
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Cofrinhos: excluir os próprios" on public.savings_pots
  for delete to authenticated using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- transactions: o que é reserva, e em qual cofrinho.
-- ---------------------------------------------------------------------------
alter table public.transactions
  add column is_reserve boolean not null default false,
  add column pot_id uuid,
  -- Excluir o cofrinho mantém o lançamento como reserva, sem a ligação.
  add constraint transactions_pot_fk foreign key (pot_id, user_id)
    references public.savings_pots (id, user_id) on delete set null (pot_id);

comment on column public.transactions.is_reserve is 'Dinheiro guardado (saida) ou retirado (entrada) de uma reserva: não conta como gasto nem receita.';

create index transactions_pot_user_idx on public.transactions (pot_id, user_id)
  where pot_id is not null;

-- Ligado a um cofrinho ou a uma meta, é reserva. Quando a meta ou o cofrinho
-- é excluído, a ligação some mas is_reserve fica: o dinheiro não vira gasto.
create function public.mark_reserve()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.goal_id is not null or new.pot_id is not null then
    new.is_reserve := true;
  end if;
  return new;
end;
$$;

create trigger transactions_mark_reserve
  before insert or update on public.transactions
  for each row execute function public.mark_reserve();

-- Os aportes e resgates que já existem nas metas.
update public.transactions set is_reserve = true where goal_id is not null;

alter table public.transactions
  add constraint transactions_one_reserve check (num_nonnulls(goal_id, pot_id) <= 1),
  add constraint transactions_bill_not_reserve check (not (is_reserve and bill_id is not null));

grant update (is_reserve, pot_id) on public.transactions to authenticated;
