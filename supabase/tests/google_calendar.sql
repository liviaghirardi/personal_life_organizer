-- Google Agenda: conexão, fila de envio e permissões. Tudo é desfeito no final.
begin;

insert into auth.users (id, email, raw_user_meta_data)
values
  ('00000000-0000-4000-a000-00000000000a', 'agenda-a@example.com', '{"full_name":"Ana"}'),
  ('00000000-0000-4000-a000-00000000000b', 'agenda-b@example.com', '{"full_name":"Bia"}');

create temp table checks (name text, ok boolean);
grant all on checks to authenticated, service_role;
create temp table claims (n int, r jsonb);
grant all on claims to service_role;

-- ---------------------------------------------------------------- app
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000a","role":"authenticated"}', true);
insert into checks values ('Sem conexão, a situação é desligada',
  not (public.google_calendar_status() ->> 'connected')::boolean);

do $$
declare
  v_sql text;
begin
  foreach v_sql in array array[
    'select 1 from private.google_connections',
    'select 1 from private.google_events',
    'select 1 from private.google_oauth_states',
    'select public.google_start(null, ''x'', ''x'')',
    'select public.google_take_state(null, ''x'')',
    'select public.google_connect(null, ''x'', ''UTC'')',
    'select public.google_claim()',
    'select public.google_finish(null, 1, ''done'')',
    'select public.google_set_calendar(null, ''x'')',
    'select public.google_save_event(null, null, ''x'')',
    'select public.google_connection(null)',
    'select public.google_disconnect(null)',
    'select private.call_google_calendar()'
  ] loop
    begin
      execute v_sql;
      insert into checks values ('App não alcança: ' || v_sql, false);
    exception when insufficient_privilege then
      insert into checks values ('App não alcança: ' || v_sql, true);
    end;
  end loop;
end $$;

-- ---------------------------------------------------------------- conexão
set local role service_role;
select public.google_start('00000000-0000-4000-a000-00000000000a', 'estado-a', 'https://x/volta');
insert into checks values ('O pedido de A não serve para B',
  public.google_take_state('00000000-0000-4000-a000-00000000000b', 'estado-a') is null);
insert into checks values ('O pedido vale para quem começou',
  public.google_take_state('00000000-0000-4000-a000-00000000000a', 'estado-a') = 'https://x/volta');
insert into checks values ('E vale uma vez só',
  public.google_take_state('00000000-0000-4000-a000-00000000000a', 'estado-a') is null);
select public.google_connect('00000000-0000-4000-a000-00000000000a', 'token-1', 'America/Sao_Paulo');
insert into checks values ('O acesso é guardado e lido',
  public.google_connection('00000000-0000-4000-a000-00000000000a') ->> 'refresh_token' = 'token-1');
do $$
begin
  perform public.google_connect('00000000-0000-4000-a000-00000000000b', 'x', 'Marte/Olimpo');
  insert into checks values ('Fuso inválido é recusado', false);
exception when invalid_parameter_value then
  insert into checks values ('Fuso inválido é recusado', true);
end $$;

-- ---------------------------------------------------------------- fila
insert into claims select 1, public.google_claim();
insert into checks select 'Conexão nova tem o que enviar',
  count(*) = 1 from claims, jsonb_array_elements(r) c
  where n = 1 and c ->> 'user_id' like '%00a' and c ->> 'refresh_token' = 'token-1' and c -> 'events' = '{}'::jsonb;
insert into claims select 2, public.google_claim();
insert into checks select 'Uma rodada por vez',
  not exists (select 1 from claims, jsonb_array_elements(r) c where n = 2 and c ->> 'user_id' like '%00a');
select public.google_set_calendar('00000000-0000-4000-a000-00000000000a', 'agenda-1');
select public.google_save_event('00000000-0000-4000-a000-00000000000a', '00000000-0000-4000-b000-000000000001', 'h1');
select public.google_finish('00000000-0000-4000-a000-00000000000a', 1, 'done');

set local role authenticated;
insert into checks values ('Depois do envio, tudo em dia',
  (public.google_calendar_status() ->> 'connected')::boolean
  and not (public.google_calendar_status() ->> 'pending')::boolean
  and public.google_calendar_status() ->> 'synced_at' is not null);

insert into public.items (id, kind, title, date) values ('00000000-0000-4000-b000-000000000002', 'tarefa', 'Tarefa', '2027-02-01');
insert into checks values ('Tarefa não dispara envio', not (public.google_calendar_status() ->> 'pending')::boolean);
insert into public.items (id, kind, title, date) values ('00000000-0000-4000-b000-000000000003', 'evento', 'Evento', '2027-02-01');
insert into checks values ('Evento novo dispara envio', (public.google_calendar_status() ->> 'pending')::boolean);

set local role service_role;
insert into claims select 3, public.google_claim();
insert into checks select 'A rodada traz o que já foi enviado', (c ->> 'calendar_id') = 'agenda-1'
    and c -> 'events' ->> '00000000-0000-4000-b000-000000000001' = 'h1'
  from claims, jsonb_array_elements(r) c where n = 3 and c ->> 'user_id' like '%00a';
-- Uma mudança no meio do envio continua pendente.
set local role authenticated;
update public.items set title = 'Mudou' where id = '00000000-0000-4000-b000-000000000003';
set local role service_role;
select public.google_finish('00000000-0000-4000-a000-00000000000a',
  (select (c ->> 'version')::bigint from claims, jsonb_array_elements(r) c where n = 3 and c ->> 'user_id' like '%00a'), 'done');
set local role authenticated;
insert into checks values ('Mudança durante o envio não se perde', (public.google_calendar_status() ->> 'pending')::boolean);

set local role service_role;
insert into claims select 4, public.google_claim();
select public.google_finish('00000000-0000-4000-a000-00000000000a',
  (select (c ->> 'version')::bigint from claims, jsonb_array_elements(r) c where n = 4 and c ->> 'user_id' like '%00a'), 'done');
set local role authenticated;
delete from public.items where id = '00000000-0000-4000-b000-000000000002';
insert into checks values ('Excluir tarefa não dispara', not (public.google_calendar_status() ->> 'pending')::boolean);
delete from public.items where id = '00000000-0000-4000-b000-000000000003';
insert into checks values ('Excluir evento dispara', (public.google_calendar_status() ->> 'pending')::boolean);

set local role service_role;
select public.google_finish('00000000-0000-4000-a000-00000000000a', 0, 'retry');
insert into claims select 5, public.google_claim();
insert into checks select 'Depois de falhar, espera antes de tentar',
  not exists (select 1 from claims, jsonb_array_elements(r) c where n = 5 and c ->> 'user_id' like '%00a');
select public.google_finish('00000000-0000-4000-a000-00000000000a', 0, 'reconnect');
insert into claims select 6, public.google_claim();
insert into checks select 'Acesso recusado para o envio',
  not exists (select 1 from claims, jsonb_array_elements(r) c where n = 6 and c ->> 'user_id' like '%00a');
select public.google_connect('00000000-0000-4000-a000-00000000000a', 'token-2', 'America/Sao_Paulo');
insert into claims select 7, public.google_claim();
insert into checks select 'Conectar de novo retoma na mesma agenda',
  count(*) = 1 from claims, jsonb_array_elements(r) c
  where n = 7 and c ->> 'user_id' like '%00a' and c ->> 'refresh_token' = 'token-2' and c ->> 'calendar_id' = 'agenda-1';

-- ---------------------------------------------------------------- B, agendamento e saída
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000b","role":"authenticated"}', true);
insert into checks values ('B não vê a conexão de A', not (public.google_calendar_status() ->> 'connected')::boolean);
insert into public.items (kind, title, date) values ('evento', 'De B', '2027-02-01');

reset role;
insert into checks select 'Agendamento ativo', count(*) = 1 and bool_and(active) from cron.job where jobname = 'lune-google-agenda';
create temp table queued as select count(*) as n from net.http_request_queue;
update private.google_connections set locked_until = null;
select private.call_google_calendar();
insert into checks select 'Com algo a enviar, chama a função',
  (select count(*) from net.http_request_queue) = (select n + 1 from queued);

select public.google_disconnect('00000000-0000-4000-a000-00000000000a');
insert into checks select 'Desligar apaga o acesso e o registro',
  not exists (select 1 from vault.secrets where name like 'google_refresh_token_%00a')
  and not exists (select 1 from private.google_events where user_id = '00000000-0000-4000-a000-00000000000a');
select public.google_connect('00000000-0000-4000-a000-00000000000b', 'token-b', 'UTC');
delete from auth.users where id = '00000000-0000-4000-a000-00000000000b';
insert into checks select 'Excluir a conta apaga o acesso',
  not exists (select 1 from vault.secrets where name like 'google_refresh_token_%00b');

select name, ok from checks order by ok, name;

rollback;
