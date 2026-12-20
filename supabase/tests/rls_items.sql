-- Teste de RLS do modelo central (items, item_completions, inbox).
-- Roda tudo numa transação desfeita no final: não deixa dados no banco.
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

insert into public.items (id, title, date) values ('00000000-0000-4000-b000-000000000001', 'Item da A', current_date);
insert into public.item_completions (item_id, occurrence_date) values ('00000000-0000-4000-b000-000000000001', current_date);
insert into public.inbox (content) values ('Captura da A');

insert into checks select 'A vê o próprio item', count(*) = 1 from public.items;
insert into checks select 'A vê a própria conclusão', count(*) = 1 from public.item_completions;
insert into checks select 'A vê a própria captura', count(*) = 1 from public.inbox;
-- Como o app marca como feito (upsert com ignoreDuplicates): repetir não duplica.
insert into public.item_completions (item_id, occurrence_date)
values ('00000000-0000-4000-b000-000000000001', current_date)
on conflict (item_id, occurrence_date) do nothing;
insert into checks select 'Marcar de novo não duplica', count(*) = 1 from public.item_completions;
insert into checks select 'user_id preenchido sozinho', bool_and(user_id = '00000000-0000-4000-a000-00000000000a') from public.items;

-- ---------------------------------------------------------------- usuária B
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000b","role":"authenticated"}', true);

insert into checks select 'B não vê itens da A', count(*) = 0 from public.items;
insert into checks select 'B não vê conclusões da A', count(*) = 0 from public.item_completions;
insert into checks select 'B não vê capturas da A', count(*) = 0 from public.inbox;

with u as (update public.items set title = 'invadido' returning 1)
insert into checks select 'B não altera itens da A', count(*) = 0 from u;
with d as (delete from public.items returning 1)
insert into checks select 'B não exclui itens da A', count(*) = 0 from d;
with d as (delete from public.inbox returning 1)
insert into checks select 'B não exclui capturas da A', count(*) = 0 from d;

do $$
begin
  insert into public.items (title, user_id) values ('fingindo ser A', '00000000-0000-4000-a000-00000000000a');
  insert into checks values ('B não cria item em nome da A', false);
exception when insufficient_privilege then
  insert into checks values ('B não cria item em nome da A', true);
end $$;

do $$
begin
  insert into public.item_completions (item_id, occurrence_date)
  values ('00000000-0000-4000-b000-000000000001', current_date + 1);
  insert into checks values ('B não conclui item da A', false);
exception when insufficient_privilege then
  insert into checks values ('B não conclui item da A', true);
end $$;

-- ---------------------------------------------------------------- anônimo
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);

do $$
begin
  perform 1 from public.items;
  insert into checks values ('Anônimo não lê itens', false);
exception when insufficient_privilege then
  insert into checks values ('Anônimo não lê itens', true);
end $$;

-- ---------------------------------------------------------------- de volta à A
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000a","role":"authenticated"}', true);
insert into checks select 'Item da A continua intacto', count(*) = 1 from public.items where title = 'Item da A';

reset role;
select name, ok from checks;

rollback;
