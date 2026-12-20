-- Teste da função organize_inbox_entry (caixa de entrada -> item).
-- Roda numa transação desfeita no final: não deixa dados no banco.

begin;
create temp table checks (name text, ok boolean) on commit drop;
grant all on checks to authenticated;
insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-a000-00000000000a', 'teste-a@lune.invalid', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-a000-00000000000b', 'teste-b@lune.invalid', 'authenticated', 'authenticated');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000a","role":"authenticated"}', true);
insert into public.inbox (id, content) values ('00000000-0000-4000-c000-000000000001', 'Revisar crase'), ('00000000-0000-4000-c000-000000000002', 'Outra');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000b","role":"authenticated"}', true);
do $$ begin
  perform public.organize_inbox_entry('00000000-0000-4000-c000-000000000001', 'tarefa', 'roubada');
  insert into checks values ('B não organiza captura da A', false);
exception when no_data_found then
  insert into checks values ('B não organiza captura da A', true);
end $$;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000a","role":"authenticated"}', true);
insert into checks select 'captura da A continua lá', count(*) = 2 from public.inbox;
select public.organize_inbox_entry('00000000-0000-4000-c000-000000000001', 'tarefa', '  Revisar crase  ', 'estudos', '', current_date, null, null, 'FREQ=DAILY');
insert into checks select 'virou item, com título aparado e sem nota vazia', count(*) = 1 from public.items where title = 'Revisar crase' and area = 'estudos' and notes is null and rrule = 'FREQ=DAILY';
insert into checks select 'captura saiu da caixa', count(*) = 1 from public.inbox;

-- Regra do item inválida (repetição sem data): nada pode mudar.
do $$ begin
  perform public.organize_inbox_entry('00000000-0000-4000-c000-000000000002', 'tarefa', 'x', 'geral', null, null, null, null, 'FREQ=DAILY');
  insert into checks values ('erro desfaz tudo', false);
exception when check_violation then
  insert into checks values ('erro desfaz tudo', (select count(*) = 1 from public.inbox));
end $$;
reset role;
select name, ok from checks;
rollback;
