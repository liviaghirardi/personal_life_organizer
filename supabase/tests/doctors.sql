-- Teste de RLS e da agenda dos médicos (consultas e retorno periódico).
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

insert into public.doctors (specialty, doctor_name, interval_months)
values ('Dermatologia', 'Dra. Ana', 6);

insert into checks select 'Sem consulta, sem lembrete de retorno',
  (select return_item_id is null from public.doctors);

insert into public.appointments (doctor_id, on_date, at_time, notes)
select id, '2026-01-31', '14:30', 'Pele ok' from public.doctors;

insert into checks select 'A consulta vira evento na agenda',
  exists (select 1 from public.items i join public.appointments a on a.item_id = i.id
           where i.kind = 'evento' and i.area = 'saude' and i.title = 'Consulta: Dermatologia'
             and i.date = '2026-01-31' and i.start_time = '14:30' and i.reminder_minutes = 1440);
insert into checks select 'Retorno = última consulta + intervalo (fim de mês)',
  exists (select 1 from public.items i join public.doctors d on d.return_item_id = i.id
           where i.title = 'Marcar retorno: Dermatologia' and i.date = '2026-07-31'
             and i.kind = 'tarefa' and i.reminder_minutes = 10080);

-- Consulta mais nova move o retorno, sem criar outro item.
insert into public.appointments (doctor_id, on_date)
select id, '2026-08-31' from public.doctors;
insert into checks select 'Nova consulta move o retorno',
  (select i.date = '2027-02-28' from public.items i join public.doctors d on d.return_item_id = i.id);
insert into checks select 'Um só lembrete de retorno',
  (select count(*) = 1 from public.items where title like 'Marcar retorno:%');

-- Mudar a data da consulta move o evento e o retorno.
update public.appointments set on_date = '2026-09-15', at_time = null where on_date = '2026-08-31';
insert into checks select 'Mudar a consulta move o evento',
  exists (select 1 from public.items i join public.appointments a on a.item_id = i.id
           where a.on_date = '2026-09-15' and i.date = '2026-09-15' and i.start_time is null);
insert into checks select 'Mudar a consulta move o retorno',
  (select i.date = '2027-03-15' from public.items i join public.doctors d on d.return_item_id = i.id);

-- Mudar intervalo e especialidade.
update public.doctors set interval_months = 12, specialty = 'Dermato';
insert into checks select 'Mudar o intervalo move o retorno e renomeia',
  exists (select 1 from public.items i join public.doctors d on d.return_item_id = i.id
           where i.date = '2027-09-15' and i.title = 'Marcar retorno: Dermato');
insert into checks select 'Renomear a especialidade renomeia as consultas na agenda',
  (select count(*) = 2 from public.items where title = 'Consulta: Dermato');

-- Sem intervalo: o lembrete some.
update public.doctors set interval_months = null;
insert into checks select 'Sem intervalo, o lembrete de retorno some',
  (select return_item_id is null from public.doctors)
  and not exists (select 1 from public.items where title like 'Marcar retorno:%');
update public.doctors set interval_months = 12;

-- Excluir a última consulta volta o retorno para a anterior.
delete from public.appointments where on_date = '2026-09-15';
insert into checks select 'Excluir a consulta tira o evento da agenda',
  (select count(*) = 1 from public.items where title = 'Consulta: Dermato');
insert into checks select 'Excluir a última consulta volta o retorno para a anterior',
  (select i.date = '2027-01-31' from public.items i join public.doctors d on d.return_item_id = i.id);

-- Excluir o evento na agenda não apaga a consulta.
delete from public.items where title = 'Consulta: Dermato';
insert into checks select 'Excluir o evento na agenda mantém a consulta',
  (select count(*) = 1 and bool_and(item_id is null) from public.appointments);

do $$
begin
  update public.doctors set return_item_id = null;
  insert into checks values ('O app não mexe na ligação com a agenda', false);
exception when insufficient_privilege then
  insert into checks values ('O app não mexe na ligação com a agenda', true);
end $$;

do $$
begin
  insert into public.doctors (specialty, interval_months) values ('Cardiologia', 0);
  insert into checks values ('Intervalo zero é recusado', false);
exception when check_violation then
  insert into checks values ('Intervalo zero é recusado', true);
end $$;

-- Guarda o id da especialidade de A para B tentar usar.
reset role;
create temp table a_doctor on commit drop as select id from public.doctors;
grant select on a_doctor to authenticated;
set local role authenticated;

-- ---------------------------------------------------------------- usuária B
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000b","role":"authenticated"}', true);

insert into checks select 'B não vê os médicos de A', count(*) = 0 from public.doctors;
insert into checks select 'B não vê as consultas de A', count(*) = 0 from public.appointments;

do $$
begin
  insert into public.appointments (doctor_id, on_date)
  values ((select id from a_doctor), '2026-12-01');
  insert into checks values ('B não marca consulta em especialidade de A', false);
exception when foreign_key_violation then
  insert into checks values ('B não marca consulta em especialidade de A', true);
end $$;

update public.doctors set interval_months = 1;
-- B chamando a sincronização para a especialidade de A não faz nada.
select public.sync_doctor_return((select id from a_doctor));
insert into checks select 'B não cria itens com a consulta recusada', count(*) = 0 from public.items;

-- ---------------------------------------------------------------- de volta a A
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000a","role":"authenticated"}', true);

insert into checks select 'B não alterou o intervalo de A',
  (select interval_months = 12 from public.doctors);
insert into checks select 'Retorno de A continua no lugar',
  (select i.date = '2027-01-31' from public.items i join public.doctors d on d.return_item_id = i.id);

delete from public.doctors;
insert into checks select 'Excluir a especialidade apaga consultas e lembretes',
  not exists (select 1 from public.appointments)
  and not exists (select 1 from public.items where area = 'saude');

-- ---------------------------------------------------------------- anônimo
reset role;
set local role anon;
do $$
begin
  perform 1 from public.doctors;
  insert into checks values ('Anônimo não lê médicos', false);
exception when insufficient_privilege then
  insert into checks values ('Anônimo não lê médicos', true);
end $$;

reset role;
select name, ok from checks;

rollback;
