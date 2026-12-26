-- Teste dos feedbacks profissionais: data automática, validação e RLS.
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

insert into public.career_feedbacks (author, content) values ('Gestora', 'Ótima apresentação.');
insert into public.career_feedbacks (author, content, received_on)
values ('Colega', 'Documentar melhor os PRs.', '2026-11-10');

insert into checks select 'Data automática é hoje',
  (select received_on = current_date and user_id = '00000000-0000-4000-a000-00000000000a'
     from public.career_feedbacks where author = 'Gestora');
insert into checks select 'A vê os próprios feedbacks', count(*) = 2 from public.career_feedbacks;

do $$
begin
  insert into public.career_feedbacks (author, content) values ('   ', 'Texto');
  insert into checks values ('Autor obrigatório', false);
exception when check_violation then
  insert into checks values ('Autor obrigatório', true);
end $$;

do $$
begin
  insert into public.career_feedbacks (author, content) values ('Gestora', '');
  insert into checks values ('Texto obrigatório', false);
exception when check_violation then
  insert into checks values ('Texto obrigatório', true);
end $$;

do $$
begin
  insert into public.career_feedbacks (user_id, author, content)
  values ('00000000-0000-4000-a000-00000000000b', 'Falso', 'Em nome de B');
  insert into checks values ('Não cria feedback em nome de B', false);
exception when insufficient_privilege then
  insert into checks values ('Não cria feedback em nome de B', true);
end $$;

-- ---------------------------------------------------------------- usuária B
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000b","role":"authenticated"}', true);

insert into checks select 'B não vê os feedbacks de A', count(*) = 0 from public.career_feedbacks;
update public.career_feedbacks set content = 'mudado';
delete from public.career_feedbacks;

-- ---------------------------------------------------------------- anon
reset role;
set local role anon;
do $$
begin
  perform count(*) from public.career_feedbacks;
  insert into checks values ('Anônimo não lê', false);
exception when insufficient_privilege then
  insert into checks values ('Anônimo não lê', true);
end $$;

-- ---------------------------------------------------------------- de volta a A
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000a","role":"authenticated"}', true);

insert into checks select 'B não mexeu nos feedbacks de A',
  (select count(*) = 2 and bool_and(content <> 'mudado') from public.career_feedbacks);

reset role;
select name, ok from checks;

rollback;
