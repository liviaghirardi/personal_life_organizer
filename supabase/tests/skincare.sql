-- Teste de RLS e integridade do skincare e da lista de compras.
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

insert into public.skincare_products (id, name, brand, opened_on, pao_months, expires_on)
values ('00000000-0000-4000-c000-000000000001', 'Protetor solar', 'Marca X', '2026-10-01', 6, '2027-12-31');
insert into public.skincare_steps (id, routine, name, product_id, position)
values
  ('00000000-0000-4000-c000-000000000011', 'manha', 'Protetor', '00000000-0000-4000-c000-000000000001', 1),
  ('00000000-0000-4000-c000-000000000012', 'noite', 'Limpeza', null, 0);
insert into public.skincare_checks (step_id, day)
values ('00000000-0000-4000-c000-000000000011', '2026-12-30');

insert into checks select 'A vê os próprios produtos', count(*) = 1 from public.skincare_products;
insert into checks select 'A vê os próprios passos', count(*) = 2 from public.skincare_steps;
insert into checks select 'A vê as próprias marcações', count(*) = 1 from public.skincare_checks;

do $$
begin
  insert into public.skincare_steps (routine, name) values ('tarde', 'Tônico');
  insert into checks values ('Rotina fora de manhã e noite é recusada', false);
exception when invalid_text_representation then
  insert into checks values ('Rotina fora de manhã e noite é recusada', true);
end $$;

do $$
begin
  insert into public.skincare_checks (step_id, day)
  values ('00000000-0000-4000-c000-000000000011', '2026-12-30');
  insert into checks values ('Marcar o mesmo passo duas vezes no dia é recusado', false);
exception when unique_violation then
  insert into checks values ('Marcar o mesmo passo duas vezes no dia é recusado', true);
end $$;

do $$
begin
  update public.skincare_products set finished_on = '2026-09-01';
  insert into checks values ('Acabar antes de abrir é recusado', false);
exception when check_violation then
  insert into checks values ('Acabar antes de abrir é recusado', true);
end $$;

-- Lista de compras
insert into public.shopping_items (name, source, skincare_product_id)
values ('Protetor solar (Marca X)', 'skincare', '00000000-0000-4000-c000-000000000001');
do $$
begin
  insert into public.shopping_items (name, source, skincare_product_id)
  values ('Protetor de novo', 'skincare', '00000000-0000-4000-c000-000000000001');
  insert into checks values ('O mesmo produto não entra duas vezes na lista', false);
exception when unique_violation then
  insert into checks values ('O mesmo produto não entra duas vezes na lista', true);
end $$;
update public.shopping_items set checked_at = now();
insert into public.shopping_items (name, source, skincare_product_id)
values ('Protetor solar (Marca X)', 'skincare', '00000000-0000-4000-c000-000000000001');
insert into checks select 'Depois de comprado, o produto pode voltar para a lista',
  (select count(*) = 2 from public.shopping_items);
insert into public.shopping_items (name, quantity) values ('Café', '2 pacotes');
insert into checks select 'Item avulso na lista', exists (select 1 from public.shopping_items where name = 'Café');

-- ---------------------------------------------------------------- usuária B
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000b","role":"authenticated"}', true);

insert into checks select 'B não vê os produtos de A', count(*) = 0 from public.skincare_products;
insert into checks select 'B não vê os passos de A', count(*) = 0 from public.skincare_steps;
insert into checks select 'B não vê as marcações de A', count(*) = 0 from public.skincare_checks;
insert into checks select 'B não vê a lista de A', count(*) = 0 from public.shopping_items;

do $$
begin
  insert into public.skincare_checks (step_id, day)
  values ('00000000-0000-4000-c000-000000000012', '2026-12-30');
  insert into checks values ('B não marca passo de A', false);
exception when foreign_key_violation then
  insert into checks values ('B não marca passo de A', true);
end $$;

do $$
begin
  insert into public.skincare_steps (routine, name, product_id)
  values ('manha', 'Roubo', '00000000-0000-4000-c000-000000000001');
  insert into checks values ('B não usa produto de A no passo', false);
exception when foreign_key_violation then
  insert into checks values ('B não usa produto de A no passo', true);
end $$;

do $$
begin
  insert into public.shopping_items (name, source, skincare_product_id)
  values ('Roubo', 'skincare', '00000000-0000-4000-c000-000000000001');
  insert into checks values ('B não põe produto de A na lista', false);
exception when foreign_key_violation then
  insert into checks values ('B não põe produto de A na lista', true);
end $$;

update public.skincare_products set running_low = true;
delete from public.shopping_items;

-- ---------------------------------------------------------------- de volta a A
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000a","role":"authenticated"}', true);

insert into checks select 'B não alterou os produtos de A',
  (select not running_low from public.skincare_products);
insert into checks select 'B não apagou a lista de A', (select count(*) = 3 from public.shopping_items);

delete from public.skincare_products;
insert into checks select 'Excluir o produto mantém o passo, sem o produto',
  (select product_id is null from public.skincare_steps where name = 'Protetor');
insert into checks select 'Excluir o produto mantém o item na lista, sem a ligação',
  (select count(*) = 2 and bool_and(skincare_product_id is null)
     from public.shopping_items where name like 'Protetor%');

delete from public.skincare_steps where name = 'Protetor';
insert into checks select 'Excluir o passo apaga as marcações dele', count(*) = 0 from public.skincare_checks;

-- ---------------------------------------------------------------- anônimo
reset role;
set local role anon;
do $$
begin
  perform 1 from public.shopping_items;
  insert into checks values ('Anônimo não lê a lista de compras', false);
exception when insufficient_privilege then
  insert into checks values ('Anônimo não lê a lista de compras', true);
end $$;

reset role;
select name, ok from checks;

rollback;
