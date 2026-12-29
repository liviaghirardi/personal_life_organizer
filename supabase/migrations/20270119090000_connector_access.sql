/*
  Acesso dos conectores (o LUNÉ dentro do Claude).

  Um conector entra com o OAuth do Supabase e age como a própria pessoa: o
  token dele tem o mesmo sub e o mesmo papel (authenticated) do app. O que o
  diferencia é o client_id. Sem estas regras ele leria tudo pela API, até
  Financeiro, Médicos e Diário, porque o PIN só existe na tela.

  Tudo nasce fechado para conectores: uma tabela nova precisa da política
  "Conectores: sem acesso" (supabase/tests/connector_access.sql avisa se
  faltar) e uma função nova só abre se entrar em check_connector_request.
  O app não tem client_id, então nada muda para ele.
*/

-- ------------------------------------------------------------- tabelas fechadas
do $$
declare
  v_table text;
begin
  for v_table in
    select c.relname from pg_catalog.pg_class c
     where c.relnamespace = 'public'::regnamespace
       and c.relkind in ('r', 'p')
       and c.relname not in (
         'items', 'item_completions', 'inbox', 'project_tasks',
         'contests', 'contest_subjects', 'contest_topics', 'topic_reviews',
         'contest_days_off', 'schedule_adjustments'
       )
  loop
    execute format(
      'create policy "Conectores: sem acesso" on public.%I as restrictive for all to authenticated
         using ((select auth.jwt() ->> ''client_id'') is null)',
      v_table
    );
  end loop;
end $$;

create policy "Conectores: sem acesso" on storage.objects
  as restrictive for all to authenticated
  using ((select auth.jwt() ->> 'client_id') is null);

-- ---------------------------------------------------------------- caixa de entrada
create policy "Conectores: não alteram capturas" on public.inbox
  as restrictive for update to authenticated
  using ((select auth.jwt() ->> 'client_id') is null);
create policy "Conectores: não excluem capturas" on public.inbox
  as restrictive for delete to authenticated
  using ((select auth.jwt() ->> 'client_id') is null);

-- ------------------------------------------------------------------------ contas
-- Concluir uma conta lança o pagamento no Financeiro. Como o conector não
-- alcança essas tabelas, a conta ficaria concluída sem o lançamento.
create function private.is_bill_item(p_item_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.recurring_bills
     where item_id = p_item_id and user_id = (select auth.uid())
  );
$$;
revoke execute on function private.is_bill_item from public, anon;
grant execute on function private.is_bill_item to authenticated;

create policy "Conectores: não alteram contas" on public.items
  as restrictive for update to authenticated
  using ((select auth.jwt() ->> 'client_id') is null or not private.is_bill_item(id));
create policy "Conectores: não excluem contas" on public.items
  as restrictive for delete to authenticated
  using ((select auth.jwt() ->> 'client_id') is null or not private.is_bill_item(id));
create policy "Conectores: não pagam contas" on public.item_completions
  as restrictive for insert to authenticated
  with check ((select auth.jwt() ->> 'client_id') is null or not private.is_bill_item(item_id));
create policy "Conectores: não reabrem contas" on public.item_completions
  as restrictive for delete to authenticated
  using ((select auth.jwt() ->> 'client_id') is null or not private.is_bill_item(item_id));

-- ----------------------------------------------------------------------- projetos
-- Só as tarefas que já estão na agenda, para concluir por lá valer aqui também.
create policy "Conectores: só tarefas da agenda" on public.project_tasks
  as restrictive for all to authenticated
  using ((select auth.jwt() ->> 'client_id') is null or item_id is not null);
create policy "Conectores: não criam tarefas de projeto" on public.project_tasks
  as restrictive for insert to authenticated
  with check ((select auth.jwt() ->> 'client_id') is null);
create policy "Conectores: não excluem tarefas de projeto" on public.project_tasks
  as restrictive for delete to authenticated
  using ((select auth.jwt() ->> 'client_id') is null);

-- ---------------------------------------------------------------------- concursos
-- Leem o edital; mudam só o que o cronograma muda.
do $$
declare
  v_rule text[];
begin
  foreach v_rule slice 1 in array array[
    ['contests', 'insert'], ['contests', 'update'], ['contests', 'delete'],
    ['contest_subjects', 'insert'], ['contest_subjects', 'update'], ['contest_subjects', 'delete'],
    ['contest_topics', 'insert'], ['contest_topics', 'delete'],
    ['contest_days_off', 'update'], ['contest_days_off', 'delete'],
    ['schedule_adjustments', 'update'], ['schedule_adjustments', 'delete']
  ] loop
    execute format(
      'create policy %I on public.%I as restrictive for %s to authenticated %s
         ((select auth.jwt() ->> ''client_id'') is null)',
      'Conectores: sem ' || v_rule[2], v_rule[1], v_rule[2],
      case when v_rule[2] = 'insert' then 'with check' else 'using' end
    );
  end loop;
end $$;

-- ----------------------------------------------------------------------- funções
-- Algumas funções são security definer e não passam pelo RLS. A API chama esta
-- antes de cada pedido e só deixa o conector usar as da lista.
create function public.check_connector_request()
returns void
language plpgsql
stable
security invoker
set search_path = ''
as $$
begin
  if auth.jwt() ->> 'client_id' is null then
    return;
  end if;
  if current_setting('request.path', true) like '/rpc/%'
     and current_setting('request.path', true) <> '/rpc/adjust_contest_schedule' then
    raise exception 'Conectores não usam esta função' using errcode = '42501';
  end if;
end;
$$;

comment on function public.check_connector_request is
  'Roda antes de cada pedido da API (pgrst.db_pre_request): limita as funções que um conector usa.';

alter role authenticator set pgrst.db_pre_request = 'public.check_connector_request';
notify pgrst, 'reload config';
notify pgrst, 'reload schema';
