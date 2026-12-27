-- Notificações push: aparelhos, reserva de avisos e permissões. Tudo é desfeito no final.
begin;

insert into auth.users (id, email, raw_user_meta_data)
values
  ('00000000-0000-4000-a000-00000000000a', 'push-a@example.com', '{"full_name":"Ana"}'),
  ('00000000-0000-4000-a000-00000000000b', 'push-b@example.com', '{"full_name":"Bia"}');

create temp table checks (name text, ok boolean);
grant all on checks to authenticated, service_role, anon;

-- ---------------------------------------------------------------- usuária A
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000a","role":"authenticated"}', true);

select public.save_push_subscription('https://fcm.googleapis.com/fcm/send/teste-1', 'k', 'a', 'America/Sao_Paulo');
select public.save_push_subscription('https://web.push.apple.com/teste-2', 'k', 'a', 'Europe/Lisbon');

do $$
declare
  v_case record;
begin
  for v_case in
    select * from (values
      ('Fuso inválido é recusado', 'https://fcm.googleapis.com/x', 'Marte/Olimpo'),
      ('Endereço de outro site é recusado', 'https://exemplo.com/x', 'America/Sao_Paulo'),
      ('Endereço disfarçado é recusado', 'https://exemplo.com/fcm.googleapis.com/', 'America/Sao_Paulo'),
      ('Domínio parecido é recusado', 'https://fakegoogleapis.com/x', 'America/Sao_Paulo'),
      ('Endereço sem https é recusado', 'http://fcm.googleapis.com/x', 'America/Sao_Paulo')
    ) t (name, endpoint, tz)
  loop
    begin
      perform public.save_push_subscription(v_case.endpoint, 'k', 'a', v_case.tz);
      insert into checks values (v_case.name, false);
    exception when check_violation or invalid_parameter_value then
      insert into checks values (v_case.name, true);
    end;
  end loop;
end $$;

do $$
declare
  v_sql text;
begin
  foreach v_sql in array array[
    'select 1 from private.push_subscriptions',
    'select 1 from private.notification_log',
    'select public.push_targets()',
    'select public.push_secret_matches(''x'')',
    'select public.claim_notification(null, null, now())',
    'select public.release_notification(null, null, now())',
    'select public.drop_push_subscription(null)',
    'select private.call_send_notifications()',
    'select 1 from vault.decrypted_secrets'
  ] loop
    begin
      execute v_sql;
      insert into checks values ('App não alcança: ' || v_sql, false);
    exception when insufficient_privilege then
      insert into checks values ('App não alcança: ' || v_sql, true);
    end;
  end loop;
end $$;

-- ---------------------------------------------------------------- sem login
set local role anon;
do $$
begin
  perform public.save_push_subscription('https://fcm.googleapis.com/x', 'k', 'a', 'America/Sao_Paulo');
  insert into checks values ('Sem login não inscreve', false);
exception when insufficient_privilege then
  insert into checks values ('Sem login não inscreve', true);
end $$;

-- ---------------------------------------------------------------- usuária B
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000b","role":"authenticated"}', true);
select public.delete_push_subscription('https://web.push.apple.com/teste-2');
reset role;
insert into checks select 'B não tira o aparelho de A', count(*) = 2
  from private.push_subscriptions where user_id = '00000000-0000-4000-a000-00000000000a';

set local role authenticated;
select public.save_push_subscription('https://fcm.googleapis.com/fcm/send/teste-1', 'k2', 'a2', 'America/Manaus');
reset role;
insert into checks select 'Aparelho que troca de conta passa para a nova',
  count(*) = 1 and bool_and(user_id = '00000000-0000-4000-a000-00000000000b' and p256dh = 'k2' and time_zone = 'America/Manaus')
  from private.push_subscriptions where endpoint like '%/teste-1';

set local role authenticated;
select public.save_push_subscription('https://fcm.googleapis.com/fcm/send/n' || n, 'k', 'a', 'America/Sao_Paulo')
  from generate_series(1, 12) n;
reset role;
insert into checks select 'Guarda até 10 aparelhos', count(*) = 10
  from private.push_subscriptions where user_id = '00000000-0000-4000-a000-00000000000b';

-- ---------------------------------------------------------------- Edge Function
update public.profiles set notify_reminders = false, notify_daily_summary = false
 where id = '00000000-0000-4000-a000-00000000000b';
set local role service_role;
insert into checks select 'Destinos: só quem quer avisos, com fuso e aparelhos',
  count(*) filter (where t ->> 'user_id' like '%00b') = 0
  and count(*) filter (
    where t ->> 'user_id' like '%00a' and t ->> 'time_zone' = 'Europe/Lisbon'
      and jsonb_array_length(t -> 'devices') = 1 and (t ->> 'reminders')::boolean
  ) = 1
  from jsonb_array_elements(public.push_targets()) t;

insert into checks values ('Aviso é reservado uma vez só',
  public.claim_notification('00000000-0000-4000-a000-00000000000a', null, '2027-01-01 09:00Z')
  and not public.claim_notification('00000000-0000-4000-a000-00000000000a', null, '2027-01-01 09:00Z'));
select public.release_notification('00000000-0000-4000-a000-00000000000a', null, '2027-01-01 09:00Z');
insert into checks values ('Reserva desfeita pode sair de novo',
  public.claim_notification('00000000-0000-4000-a000-00000000000a', null, '2027-01-01 09:00Z'));
insert into checks values ('Segredo errado é recusado',
  not public.push_secret_matches('errado') and not coalesce(public.push_secret_matches(null), false));
reset role;
insert into checks select 'Segredo certo é aceito', public.push_secret_matches(decrypted_secret)
  from vault.decrypted_secrets where name = 'push_cron_secret';

-- ---------------------------------------------------------------- agendamento
insert into checks select 'Envio a cada minuto e limpeza diária', count(*) = 2 and bool_and(active)
  from cron.job where jobname in ('lune-notificacoes', 'lune-notificacoes-limpeza');
create temp table queued as select count(*) as n from net.http_request_queue;
select private.call_send_notifications();
insert into checks select 'Com aparelho inscrito, chama a função',
  (select count(*) from net.http_request_queue) = (select n + 1 from queued);

select name, ok from checks order by ok, name;

rollback;
