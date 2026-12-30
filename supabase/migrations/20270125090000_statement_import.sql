-- Importar o extrato (#149): cada linha vira o que ela é. Transferência entre
-- as próprias contas, pagamento de fatura e cofrinho deixam de contar como
-- gasto ou receita.

-- Identificador da operação no extrato do banco. Sem unicidade: um estorno pode
-- repetir o número da operação original.
alter table public.transactions
  add column external_id text check (char_length(external_id) between 1 and 200);
-- A transferência aparece nos dois extratos, cada um com o seu número.
alter table public.account_transfers
  add column from_external_id text check (char_length(from_external_id) between 1 and 200),
  add column to_external_id text check (char_length(to_external_id) between 1 and 200);

comment on column public.transactions.external_id is
  'Número da operação no extrato importado, para reconhecer a linha se o arquivo voltar.';
comment on column public.account_transfers.from_external_id is
  'Número da operação no extrato da conta de onde saiu.';
comment on column public.account_transfers.to_external_id is
  'Número da operação no extrato da conta em que entrou.';
comment on column public.account_transfers.from_account_id is
  'Vazio quando a conta foi excluída ou não está no LUNÉ.';
comment on column public.account_transfers.to_account_id is
  'Vazio quando a conta foi excluída ou não está no LUNÉ.';

-- Guarda as linhas do extrato de uma vez: ou entram todas, ou nenhuma.
--
-- p_rows, uma por linha:
--   type        lancamento, reserva, fatura ou transferencia
--   kind        entrada ou saida, do ponto de vista da conta do extrato
--   pot_id, pot_name   reserva: cofrinho que já existe, ou o nome de um novo
--   settled     reserva: o movimento é anterior ao cofrinho no LUNÉ, então o
--               valor inicial já o inclui e é descontado, sem mudar o saldo
--   bill_id, bill_due_on   fatura
--   other_account_id   transferencia: a outra conta; vazio se não está no LUNÉ
-- p_replace: lançamentos comuns que as linhas passam a substituir.
create function public.import_statement(
  p_account_id uuid, p_rows jsonb, p_replace uuid[] default '{}'
)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  r record;
  v_pot uuid;
  v_new_pots uuid[] := '{}';
  v_count integer := 0;
begin
  delete from public.transactions
   where id = any (p_replace) and bill_id is null and not is_reserve;

  for r in
    select * from jsonb_to_recordset(p_rows) as x (
      type text, kind public.transaction_kind, amount numeric, description text, category text,
      occurred_on date, notes text, external_id text, pot_id uuid, pot_name text,
      settled boolean, bill_id uuid, bill_due_on date, other_account_id uuid
    )
  loop
    if r.type = 'transferencia' then
      if p_account_id is null then
        raise exception 'Escolha a conta do extrato' using errcode = '22004';
      end if;
      insert into public.account_transfers
        (from_account_id, to_account_id, amount, occurred_on, notes,
         from_external_id, to_external_id)
      values (
        case r.kind when 'saida' then p_account_id else r.other_account_id end,
        case r.kind when 'saida' then r.other_account_id else p_account_id end,
        r.amount, r.occurred_on, coalesce(r.notes, r.description),
        case r.kind when 'saida' then r.external_id end,
        case r.kind when 'entrada' then r.external_id end
      );
    elsif r.type in ('lancamento', 'reserva', 'fatura') then
      if r.type = 'fatura' and (r.bill_id is null or r.bill_due_on is null) then
        raise exception 'Escolha a fatura' using errcode = '22004';
      end if;
      v_pot := null;
      if r.type = 'reserva' then
        v_pot := r.pot_id;
        if v_pot is null and btrim(r.pot_name) <> '' then
          select id into v_pot from public.savings_pots
           where lower(btrim(name)) = lower(btrim(r.pot_name));
          if v_pot is null then
            insert into public.savings_pots (name, position)
            values (btrim(r.pot_name), (select count(*) from public.savings_pots))
            returning id into v_pot;
            v_new_pots := v_new_pots || v_pot;
          end if;
        end if;
      end if;
      insert into public.transactions
        (kind, amount, description, category, occurred_on, notes, account_id, external_id,
         is_reserve, pot_id, bill_id, bill_due_on)
      values (r.kind, r.amount, r.description, r.category, r.occurred_on, r.notes, p_account_id,
        r.external_id, r.type = 'reserva', v_pot,
        case when r.type = 'fatura' then r.bill_id end,
        case when r.type = 'fatura' then r.bill_due_on end);
    else
      raise exception 'Tipo de linha desconhecido' using errcode = '22023';
    end if;
    v_count := v_count + 1;
  end loop;

  -- O que o valor inicial já incluía sai dele, e o saldo continua o mesmo.
  update public.savings_pots p
     set starting_amount = greatest(0, p.starting_amount - s.net)
    from (
      select x.pot_id, sum(case x.kind when 'saida' then x.amount else -x.amount end) as net
        from jsonb_to_recordset(p_rows) as x (
          type text, kind public.transaction_kind, amount numeric, pot_id uuid, settled boolean
        )
       where x.type = 'reserva' and x.settled and x.pot_id is not null
       group by x.pot_id
    ) s
   where p.id = s.pot_id;
  -- Num cofrinho novo, só retiradas querem dizer que ele já tinha esse dinheiro.
  update public.savings_pots p
     set starting_amount = greatest(0, -s.net)
    from (
      select t.pot_id, sum(case t.kind when 'saida' then t.amount else -t.amount end) as net
        from public.transactions t
       where t.pot_id = any (v_new_pots)
       group by t.pot_id
    ) s
   where p.id = s.pot_id;

  return v_count;
end;
$$;

revoke execute on function public.import_statement from public, anon;
grant execute on function public.import_statement to authenticated;
