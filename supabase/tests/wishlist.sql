-- Teste da wishlist: links seguros, meta ligada, compra e permissões.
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

-- ---------------------------------------------------------------- usuária B
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000b","role":"authenticated"}', true);
insert into public.financial_goals (id, name, target_amount)
values ('00000000-0000-4000-e000-00000000000b', 'Meta de B', 1000);

-- ---------------------------------------------------------------- usuária A
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000a","role":"authenticated"}', true);

insert into public.financial_goals (id, name, target_amount)
values ('00000000-0000-4000-e000-00000000000a', 'Notebook', 5000);

insert into public.wishlist_items (id, name, price, url, priority, saved_amount)
values ('00000000-0000-4000-f000-000000000001', 'Tênis', 400, 'https://loja.example/tenis', 'alta', 150);
insert into public.wishlist_items (id, name, price, goal_id)
values ('00000000-0000-4000-f000-000000000002', 'Notebook', 5000, '00000000-0000-4000-e000-00000000000a');

insert into checks select 'Prioridade média por padrão',
  (select priority = 'media' from public.wishlist_items where name = 'Notebook');
insert into checks select 'A vê a própria wishlist', count(*) = 2 from public.wishlist_items;

do $$
begin
  insert into public.wishlist_items (name, price, url) values ('Errado', 10, 'javascript:alert(1)');
  insert into checks values ('Link só http(s)', false);
exception when check_violation then
  insert into checks values ('Link só http(s)', true);
end $$;

do $$
begin
  insert into public.wishlist_items (name, price) values ('Errado', 0);
  insert into checks values ('Preço maior que zero', false);
exception when check_violation then
  insert into checks values ('Preço maior que zero', true);
end $$;

do $$
begin
  insert into public.wishlist_items (name, price, goal_id)
  values ('Errado', 10, '00000000-0000-4000-e000-00000000000b');
  insert into checks values ('Não liga a meta de outra pessoa', false);
exception when foreign_key_violation then
  insert into checks values ('Não liga a meta de outra pessoa', true);
end $$;

do $$
begin
  update public.wishlist_items set purchased_at = now() where name = 'Tênis';
  insert into checks values ('Comprado só pela função', false);
exception when insufficient_privilege then
  insert into checks values ('Comprado só pela função', true);
end $$;

-- Comprar lançando a saída.
select public.purchase_wishlist_item('00000000-0000-4000-f000-000000000001', 380, '2026-12-20');
insert into checks select 'Compra marca o item e lança a saída',
  (select w.purchased_at is not null and t.kind = 'saida' and t.amount = 380
          and t.category = 'Compras' and t.description = 'Tênis' and t.occurred_on = '2026-12-20'
     from public.wishlist_items w join public.transactions t on t.id = w.transaction_id
    where w.name = 'Tênis');

do $$
begin
  perform public.purchase_wishlist_item('00000000-0000-4000-f000-000000000001', 380);
  insert into checks values ('Não compra duas vezes', false);
exception when check_violation then
  insert into checks values ('Não compra duas vezes', true);
end $$;

-- Comprar sem lançar.
select public.purchase_wishlist_item('00000000-0000-4000-f000-000000000002');
insert into checks select 'Compra sem lançar não cria saída',
  (select purchased_at is not null and transaction_id is null
     from public.wishlist_items where name = 'Notebook')
  and (select count(*) = 1 from public.transactions);

-- Desfazer apaga a saída.
select public.undo_wishlist_purchase('00000000-0000-4000-f000-000000000001');
insert into checks select 'Desfazer volta o item e apaga a saída',
  (select purchased_at is null and transaction_id is null from public.wishlist_items where name = 'Tênis')
  and (select count(*) = 0 from public.transactions);

delete from public.financial_goals where name = 'Notebook';
insert into checks select 'Excluir a meta mantém o item',
  (select goal_id is null from public.wishlist_items where name = 'Notebook');

-- ---------------------------------------------------------------- usuária B
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000b","role":"authenticated"}', true);

insert into checks select 'B não vê a wishlist de A', count(*) = 0 from public.wishlist_items;
update public.wishlist_items set price = 1;
delete from public.wishlist_items;

do $$
begin
  perform public.purchase_wishlist_item('00000000-0000-4000-f000-000000000001', 10);
  insert into checks values ('B não compra o item de A', false);
exception when no_data_found then
  insert into checks values ('B não compra o item de A', true);
end $$;

do $$
begin
  perform public.undo_wishlist_purchase('00000000-0000-4000-f000-000000000002');
  insert into checks values ('B não desfaz a compra de A', false);
exception when no_data_found then
  insert into checks values ('B não desfaz a compra de A', true);
end $$;

-- ---------------------------------------------------------------- anon
reset role;
set local role anon;
do $$
begin
  perform public.purchase_wishlist_item('00000000-0000-4000-f000-000000000001');
  insert into checks values ('Anônimo não chama a função', false);
exception when insufficient_privilege then
  insert into checks values ('Anônimo não chama a função', true);
end $$;

-- ---------------------------------------------------------------- de volta a A
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000a","role":"authenticated"}', true);

insert into checks select 'B não mexeu na wishlist de A',
  (select count(*) = 2 and bool_and(price > 1) from public.wishlist_items);

reset role;
select name, ok from checks;

rollback;
