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
    'select public.google_claim_reads()',
    'select public.google_finish_read(null, ''done'')',
    'select public.google_save_calendars(null, ''[]'')',
    'select public.google_replace_events(null, ''x'', ''[]'')',
    'insert into public.google_calendars (user_id, calendar_id, name) values (''00000000-0000-4000-a000-00000000000a'', ''x'', ''x'')',
    'update public.google_calendar_events set title = ''x''',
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

-- ---------------------------------------------------------------- leitura
insert into checks select 'Quem não permitiu a leitura não é lido',
  not exists (select 1 from jsonb_array_elements(public.google_claim_reads()) c where c ->> 'user_id' like '%00a');
select public.google_connect('00000000-0000-4000-a000-00000000000a', 'token-3', 'America/Sao_Paulo', true);
reset role;
create temp table reads (n int, r jsonb);
grant all on reads to service_role;
set local role service_role;
insert into reads select 1, public.google_claim_reads();
insert into checks select 'Com a permissão, entra na vez', count(*) = 1 from reads, jsonb_array_elements(r) c
  where n = 1 and c ->> 'user_id' like '%00a' and c ->> 'refresh_token' = 'token-3' and c ->> 'calendar_id' = 'agenda-1';
insert into reads select 2, public.google_claim_reads();
insert into checks select 'Uma leitura por vez',
  not exists (select 1 from reads, jsonb_array_elements(r) c where n = 2 and c ->> 'user_id' like '%00a');
insert into checks values ('Agendas novas começam visíveis',
  jsonb_array_length(public.google_save_calendars('00000000-0000-4000-a000-00000000000a',
    '[{"id":"c1","name":"Família","color":"#aa3366"},{"id":"c2","name":"Feriados","color":null}]')) = 2);
select public.google_replace_events('00000000-0000-4000-a000-00000000000a', c,
  '[{"event_id":"e1","title":"Almoço","starts_on":"2027-02-01","start_time":"12:00:00","ends_on":"2027-02-01","end_time":"13:00:00","link":"https://x"},
    {"event_id":"e2","title":"Viagem","starts_on":"2027-02-01","start_time":null,"ends_on":"2027-02-03","end_time":null,"link":null}]')
  from unnest(array['c1', 'c2']) c;
select public.google_replace_events('00000000-0000-4000-a000-00000000000a', 'c1',
  '[{"event_id":"e2","title":"Viagem","starts_on":"2027-02-01","start_time":null,"ends_on":"2027-02-03","end_time":null,"link":null}]');
select public.google_finish_read('00000000-0000-4000-a000-00000000000a', 'done');

set local role authenticated;
insert into checks select 'O que saiu do Google sai daqui', count(*) = 1 from public.google_calendar_events where calendar_id = 'c1';
insert into checks values ('A situação mostra a leitura',
  (public.google_calendar_status() ->> 'can_read')::boolean and public.google_calendar_status() ->> 'read_at' is not null);
select public.google_show_calendar('c2', false);
insert into checks select 'Desligar uma agenda apaga as cópias dela', count(*) = 0 from public.google_calendar_events where calendar_id = 'c2';
set local role service_role;
select public.google_replace_events('00000000-0000-4000-a000-00000000000a', 'c2',
  '[{"event_id":"e1","title":"X","starts_on":"2027-02-01","start_time":null,"ends_on":"2027-02-01","end_time":null,"link":null}]');
insert into checks select 'E a leitura em andamento não traz de volta', count(*) = 0
  from public.google_calendar_events where calendar_id = 'c2';
insert into checks values ('A escolha continua na leitura seguinte',
  public.google_save_calendars('00000000-0000-4000-a000-00000000000a',
    '[{"id":"c1","name":"Família","color":"#aa3366"},{"id":"c2","name":"Feriados","color":null}]') = '["c1"]');
insert into reads select 3, public.google_claim_reads();
insert into checks select 'Depois de ler, espera a próxima vez',
  not exists (select 1 from reads, jsonb_array_elements(r) c where n = 3 and c ->> 'user_id' like '%00a');
set local role authenticated;
select public.google_show_calendar('c2', true);
set local role service_role;
insert into reads select 4, public.google_claim_reads();
insert into checks select 'Ligar uma agenda pede uma leitura', count(*) = 1 from reads, jsonb_array_elements(r) c
  where n = 4 and c ->> 'user_id' like '%00a';
select public.google_finish_read('00000000-0000-4000-a000-00000000000a', 'done');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000a","role":"authenticated","client_id":"claude"}', true);
insert into checks select 'Conector não vê o Google',
  (select count(*) from public.google_calendars) + (select count(*) from public.google_calendar_events) = 0;

-- ---------------------------------------------------------------- B, agendamento e saída
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000b","role":"authenticated"}', true);
insert into checks select 'B não vê os compromissos de A',
  (select count(*) from public.google_calendars) + (select count(*) from public.google_calendar_events) = 0;
do $$
begin
  perform public.google_show_calendar('c1', false);
  insert into checks values ('B não mexe nas agendas de A', false);
exception when no_data_found then
  insert into checks values ('B não mexe nas agendas de A', true);
end $$;
insert into checks values ('B não vê a conexão de A', not (public.google_calendar_status() ->> 'connected')::boolean);
insert into public.items (kind, title, date) values ('evento', 'De B', '2027-02-01');

reset role;
insert into checks select 'Agendamento ativo', count(*) = 1 and bool_and(active) from cron.job where jobname = 'lune-google-agenda';
create temp table queued as select count(*) as n from net.http_request_queue;
update private.google_connections set version = synced_version, locked_until = null, read_due_at = now() + interval '1 hour';
select private.call_google_calendar();
insert into checks select 'Sem nada na vez, não chama',
  (select count(*) from net.http_request_queue) = (select n from queued);
update private.google_connections set read_due_at = now();
select private.call_google_calendar();
insert into checks select 'Com uma leitura na vez, chama a função',
  (select count(*) from net.http_request_queue) = (select n + 1 from queued);

select public.google_disconnect('00000000-0000-4000-a000-00000000000a');
insert into checks select 'Desligar apaga o acesso e o registro',
  not exists (select 1 from vault.secrets where name like 'google_refresh_token_%00a')
  and not exists (select 1 from public.google_calendars)
  and not exists (select 1 from private.google_events where user_id = '00000000-0000-4000-a000-00000000000a');
select public.google_connect('00000000-0000-4000-a000-00000000000b', 'token-b', 'UTC');
delete from auth.users where id = '00000000-0000-4000-a000-00000000000b';
insert into checks select 'Excluir a conta apaga o acesso',
  not exists (select 1 from vault.secrets where name like 'google_refresh_token_%00b');

select name, ok from checks order by ok, name;

rollback;
