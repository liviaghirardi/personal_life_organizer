-- Teste das contas recorrentes: item na agenda, pagar = concluir, RLS.
-- Roda numa transação desfeita no final.
--   npm run db:test-rls
-- Cada linha do resultado é uma checagem; todas devem vir com ok = true.

begin;

create temp table checks (name text, ok boolean) on commit drop;
grant all on checks to authenticated, anon;

insert into auth.users (id, email, aud, role)
values
  ('00000000-0000-4000-a000-00000000000a', 'teste-a@lune.invalid', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-a000-00000000000b', 'teste-b@lune.invalid', 'authenticated', 'authenticated');

-- ---------------------------------------------------------------- usuária A
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000a","role":"authenticated"}', true);

create temp table ids (name text primary key, id uuid) on commit drop;
grant all on ids to authenticated;

insert into ids select 'celular', id from public.create_recurring_bill('Celular', 49.90, 20, '2027-01-20', 'Contas', 3);
insert into ids select 'aluguel', id from public.create_recurring_bill('Aluguel', 800, 31, '2027-02-28');

insert into checks select 'Conta vira tarefa mensal do financeiro na agenda',
  (select i.kind = 'tarefa' and i.area = 'financeiro' and i.title = 'Celular' and i.date = '2027-01-20'
      and i.rrule = 'FREQ=MONTHLY;BYMONTHDAY=20' and i.reminder_minutes = 3 * 1440
     from public.recurring_bills b join public.items i on i.id = b.item_id
    where b.id = (select id from ids where name = 'celular'));
insert into checks select 'Vencimento dia 31 usa "ou o último dia"',
  (select i.rrule = 'FREQ=MONTHLY;BYMONTHDAY=28,29,30,31;BYSETPOS=-1'
     from public.recurring_bills b join public.items i on i.id = b.item_id
    where b.id = (select id from ids where name = 'aluguel'));

do $$
begin
  perform public.create_recurring_bill('Internet', 100, 10, '2027-01-11');
  insert into checks values ('Primeiro vencimento fora do dia é recusado', false);
exception when invalid_parameter_value then
  insert into checks values ('Primeiro vencimento fora do dia é recusado', true);
end $$;

do $$
begin
  perform public.create_recurring_bill(' celular ', 10, 5, '2027-01-05');
  insert into checks values ('Conta com nome repetido é recusada', false);
exception when unique_violation then
  insert into checks values ('Conta com nome repetido é recusada', true);
end $$;

-- Pagar pelo financeiro conclui a ocorrência.
insert into public.transactions (kind, amount, description, occurred_on, bill_id, bill_due_on)
select 'saida', 49.90, 'Celular', '2027-01-18', id, '2027-01-20' from ids where name = 'celular';

insert into checks select 'Pagar conclui a ocorrência na agenda',
  exists (select 1 from public.item_completions c join public.recurring_bills b on b.item_id = c.item_id
           where b.id = (select id from ids where name = 'celular') and c.occurrence_date = '2027-01-20');

do $$
begin
  insert into public.transactions (kind, amount, description, bill_id, bill_due_on)
  select 'saida', 49.90, 'Celular de novo', id, '2027-01-20' from ids where name = 'celular';
  insert into checks values ('Pagar duas vezes o mesmo vencimento é recusado', false);
exception when unique_violation then
  insert into checks values ('Pagar duas vezes o mesmo vencimento é recusado', true);
end $$;

do $$
begin
  insert into public.transactions (kind, amount, description, bill_id, bill_due_on)
  select 'entrada', 49.90, 'Estorno', id, '2027-02-20' from ids where name = 'celular';
  insert into checks values ('Pagamento de conta como entrada é recusado', false);
exception when check_violation then
  insert into checks values ('Pagamento de conta como entrada é recusado', true);
end $$;

do $$
begin
  update public.transactions set bill_due_on = '2027-02-20' where bill_id is not null;
  insert into checks values ('Ligação do pagamento com a conta não é trocada', false);
exception when insufficient_privilege then
  insert into checks values ('Ligação do pagamento com a conta não é trocada', true);
end $$;

update public.transactions set amount = 52.00 where bill_id is not null;
insert into checks select 'Valor do pagamento pode ser corrigido',
  (select amount = 52.00 from public.transactions where bill_id is not null);

-- Excluir o pagamento reabre a ocorrência.
delete from public.transactions where bill_id = (select id from ids where name = 'celular');
insert into checks select 'Excluir o pagamento reabre a ocorrência',
  not exists (select 1 from public.item_completions c join public.recurring_bills b on b.item_id = c.item_id
               where b.id = (select id from ids where name = 'celular'));

-- Concluir na agenda registra o pagamento com o valor da conta.
insert into public.item_completions (item_id, occurrence_date)
select item_id, '2027-02-20' from public.recurring_bills where id = (select id from ids where name = 'celular');

insert into checks select 'Concluir na agenda registra o pagamento',
  (select kind = 'saida' and amount = 49.90 and description = 'Celular' and category = 'Contas'
      and occurred_on = '2027-02-20'
     from public.transactions where bill_due_on = '2027-02-20');

delete from public.item_completions where occurrence_date = '2027-02-20';
insert into checks select 'Desfazer na agenda exclui o pagamento',
  not exists (select 1 from public.transactions where bill_due_on = '2027-02-20');

-- Alterar a conta acompanha o item.
select public.update_recurring_bill((select id from ids where name = 'celular'), 'Plano do celular', 55, 20, 'Contas');
insert into checks select 'Renomear a conta renomeia o item',
  (select i.title = 'Plano do celular' and b.amount = 55
     from public.recurring_bills b join public.items i on i.id = b.item_id
    where b.id = (select id from ids where name = 'celular'));

do $$
begin
  perform public.update_recurring_bill((select id from ids where name = 'celular'), 'Plano do celular', 55, 5, 'Contas');
  insert into checks values ('Mudar o dia sem o próximo vencimento é recusado', false);
exception when invalid_parameter_value then
  insert into checks values ('Mudar o dia sem o próximo vencimento é recusado', true);
end $$;

select public.update_recurring_bill((select id from ids where name = 'celular'), 'Plano do celular', 55, 5, 'Contas', '2027-03-05');
insert into checks select 'Mudar o dia recomeça a repetição',
  (select i.date = '2027-03-05' and i.rrule = 'FREQ=MONTHLY;BYMONTHDAY=5' and b.due_day = 5
     from public.recurring_bills b join public.items i on i.id = b.item_id
    where b.id = (select id from ids where name = 'celular'));

do $$
begin
  update public.recurring_bills set item_id = gen_random_uuid();
  insert into checks values ('Ligação da conta com o item não é trocada', false);
exception when insufficient_privilege then
  insert into checks values ('Ligação da conta com o item não é trocada', true);
end $$;

-- Pagamentos para os testes de exclusão.
insert into public.transactions (kind, amount, description, bill_id, bill_due_on)
select 'saida', 55, 'Plano do celular', id, '2027-03-05' from ids where name = 'celular';
insert into public.transactions (kind, amount, description, bill_id, bill_due_on)
select 'saida', 800, 'Aluguel', id, '2027-02-28' from ids where name = 'aluguel';

-- ---------------------------------------------------------------- usuária B
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000b","role":"authenticated"}', true);

insert into checks select 'B não vê as contas de A', count(*) = 0 from public.recurring_bills;

do $$
begin
  insert into public.transactions (kind, amount, description, bill_id, bill_due_on)
  select 'saida', 10, 'Pagando a conta de A', id, '2027-04-05' from ids where name = 'celular';
  insert into checks values ('B não paga a conta de A', false);
exception when foreign_key_violation then
  insert into checks values ('B não paga a conta de A', true);
end $$;

do $$
begin
  perform public.update_recurring_bill((select id from ids where name = 'celular'), 'Hack', 1, 5);
  insert into checks values ('B não altera a conta de A', false);
exception when no_data_found then
  insert into checks values ('B não altera a conta de A', true);
end $$;

delete from public.recurring_bills;

-- ---------------------------------------------------------------- anônimo
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);

do $$
begin
  perform 1 from public.recurring_bills;
  insert into checks values ('Anônimo não lê contas', false);
exception when insufficient_privilege then
  insert into checks values ('Anônimo não lê contas', true);
end $$;

-- ---------------------------------------------------------------- de volta à A
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000a","role":"authenticated"}', true);

insert into checks select 'B não apagou as contas de A', count(*) = 2 from public.recurring_bills;

-- Excluir a conta tira o item da agenda e mantém o pagamento.
create temp table gone on commit drop as
  select item_id from public.recurring_bills where id = (select id from ids where name = 'celular');
delete from public.recurring_bills where id = (select id from ids where name = 'celular');
insert into checks select 'Excluir a conta tira o item da agenda',
  not exists (select 1 from public.items where id = (select item_id from gone));
insert into checks select 'Excluir a conta mantém o pagamento, sem ligação',
  (select bill_id is null and bill_due_on = '2027-03-05' from public.transactions where description = 'Plano do celular');

-- Excluir o item na agenda exclui a conta e mantém o pagamento.
delete from public.items where id = (select item_id from public.recurring_bills where id = (select id from ids where name = 'aluguel'));
insert into checks select 'Excluir o item exclui a conta', count(*) = 0 from public.recurring_bills;
insert into checks select 'Excluir o item mantém o pagamento',
  exists (select 1 from public.transactions where description = 'Aluguel' and bill_id is null);

reset role;
select name, ok from checks order by ok, name;

rollback;
