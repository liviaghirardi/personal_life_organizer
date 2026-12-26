-- Teste da lista de compras: origem dos itens e ligações com outros módulos.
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

insert into public.meals (id, name, at_time) values ('00000000-0000-4000-d000-000000000001', 'Café', '07:30');
insert into public.skincare_products (id, name) values ('00000000-0000-4000-c000-000000000001', 'Protetor');

insert into public.shopping_items (name) values ('Pilhas');
insert into public.shopping_items (name, source, meal_id)
values ('Granola', 'dieta', '00000000-0000-4000-d000-000000000001');
insert into public.shopping_items (name, source, skincare_product_id)
values ('Protetor', 'skincare', '00000000-0000-4000-c000-000000000001');

insert into checks select 'Item avulso por padrão',
  (select source = 'avulso' from public.shopping_items where name = 'Pilhas');
insert into checks select 'A vê a própria lista', count(*) = 3 from public.shopping_items;

do $$
begin
  insert into public.shopping_items (name, meal_id) values ('Errado', '00000000-0000-4000-d000-000000000001');
  insert into checks values ('Item de refeição precisa vir da dieta', false);
exception when check_violation then
  insert into checks values ('Item de refeição precisa vir da dieta', true);
end $$;

do $$
begin
  insert into public.shopping_items (name, source, skincare_product_id)
  values ('Errado', 'dieta', '00000000-0000-4000-c000-000000000001');
  insert into checks values ('Item de produto precisa vir do skincare', false);
exception when check_violation then
  insert into checks values ('Item de produto precisa vir do skincare', true);
end $$;

update public.shopping_items set checked_at = now() where name = 'Pilhas';
insert into checks select 'Marcar como comprado',
  (select checked_at is not null from public.shopping_items where name = 'Pilhas');

delete from public.meals;
delete from public.skincare_products;
insert into checks select 'A origem fica depois que a refeição e o produto saem',
  (select bool_and(meal_id is null and skincare_product_id is null)
          and count(*) filter (where source = 'dieta') = 1
          and count(*) filter (where source = 'skincare') = 1
     from public.shopping_items);

-- ---------------------------------------------------------------- usuária B
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000b","role":"authenticated"}', true);

insert into checks select 'B não vê a lista de A', count(*) = 0 from public.shopping_items;
update public.shopping_items set checked_at = now();
delete from public.shopping_items;

-- ---------------------------------------------------------------- de volta a A
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000a","role":"authenticated"}', true);

insert into checks select 'B não mexeu na lista de A',
  (select count(*) = 3 and count(*) filter (where checked_at is null) = 2 from public.shopping_items);

reset role;
select name, ok from checks;

rollback;
