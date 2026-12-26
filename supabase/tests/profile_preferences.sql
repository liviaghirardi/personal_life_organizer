-- Teste das preferências do perfil: padrões, validação e RLS.
-- Roda numa transação desfeita no final.
--   npm run db:test-rls
-- Cada linha do resultado é uma checagem; todas devem vir com ok = true.

begin;

create temp table checks (name text, ok boolean) on commit drop;
grant all on checks to authenticated, anon;

insert into auth.users (id, email, aud, role, raw_user_meta_data)
values
  ('00000000-0000-4000-a000-00000000000a', 'teste-a@lune.invalid', 'authenticated', 'authenticated', '{"full_name":"Ana Teste"}'),
  ('00000000-0000-4000-a000-00000000000b', 'teste-b@lune.invalid', 'authenticated', 'authenticated', '{}');

-- ---------------------------------------------------------------- usuária A
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000a","role":"authenticated"}', true);

insert into checks select 'Perfil nasce com os padrões',
  (select display_name = 'Ana' and theme = 'claro' and notify_reminders and not notify_daily_summary
     from public.profiles);

update public.profiles
   set display_name = 'Aninha', theme = 'escuro', notify_reminders = false, notify_daily_summary = true,
       avatar_path = '00000000-0000-4000-a000-00000000000a/perfil/x.jpg';
insert into checks select 'Salva nome, foto, tema e notificações',
  (select display_name = 'Aninha' and theme = 'escuro' and not notify_reminders
      and notify_daily_summary and avatar_path is not null
     from public.profiles);

do $$
begin
  update public.profiles set theme = 'neon';
  insert into checks values ('Tema inválido é recusado', false);
exception when check_violation then
  insert into checks values ('Tema inválido é recusado', true);
end $$;

do $$
begin
  update public.profiles set avatar_path = '00000000-0000-4000-a000-00000000000b/perfil/x.jpg';
  insert into checks values ('Foto só na própria pasta', false);
exception when check_violation then
  insert into checks values ('Foto só na própria pasta', true);
end $$;

-- ---------------------------------------------------------------- usuária B
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000b","role":"authenticated"}', true);
insert into checks select 'B só vê o próprio perfil', count(*) = 1 from public.profiles;
update public.profiles set theme = 'sistema';

-- ---------------------------------------------------------------- de volta a A
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000a","role":"authenticated"}', true);
insert into checks select 'B não mexeu no perfil de A',
  (select theme = 'escuro' from public.profiles);

reset role;
select name, ok from checks order by ok, name;

rollback;
