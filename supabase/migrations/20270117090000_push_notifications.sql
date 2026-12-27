-- Notificações push (#68): aparelhos inscritos, envio a cada minuto e registro
-- do que já saiu.
--
-- As tabelas ficam em `private`, fora da API: a inscrição de um aparelho é um
-- segredo (quem tem o endereço e as chaves pode enviar para ele). O app só
-- inscreve e tira aparelhos, pelas funções abaixo; quem lê é a Edge Function
-- `send-notifications`, chamada pelo pg_cron.

create extension if not exists pg_cron;
create extension if not exists pg_net;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table private.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  -- Só os serviços de push dos navegadores: a função faz pedidos a este endereço.
  endpoint text not null unique check (
    char_length(endpoint) <= 2000
    and endpoint ~ '^https://([a-z0-9-]+\.)*(googleapis\.com|google\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)/'
  ),
  p256dh text not null check (char_length(p256dh) between 1 and 200),
  auth text not null check (char_length(auth) between 1 and 100),
  -- Os horários dos itens são locais; vale o fuso do aparelho usado por último.
  time_zone text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index push_subscriptions_user_idx on private.push_subscriptions (user_id, updated_at desc);
alter table private.push_subscriptions enable row level security;

-- O que já foi enviado, para nada sair duas vezes.
create table private.notification_log (
  user_id uuid not null references auth.users (id) on delete cascade,
  -- Item ou captura; vazio no resumo do dia.
  source_id uuid,
  scheduled_for timestamptz not null,
  created_at timestamptz not null default now(),
  constraint notification_log_once unique nulls not distinct (user_id, source_id, scheduled_for)
);
create index notification_log_scheduled_idx on private.notification_log (scheduled_for);
alter table private.notification_log enable row level security;

-- ---------------------------------------------------------------------------
-- Para o app
-- ---------------------------------------------------------------------------

-- Inscreve este aparelho. Se ele era de outra conta, passa para a atual: só o
-- próprio navegador conhece o endereço.
create function public.save_push_subscription(
  p_endpoint text, p_p256dh text, p_auth text, p_time_zone text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
begin
  if v_user is null then
    raise exception 'Entre na sua conta.' using errcode = '42501';
  end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = p_time_zone) then
    raise exception 'Fuso horário inválido.' using errcode = '22023';
  end if;

  insert into private.push_subscriptions as s (user_id, endpoint, p256dh, auth, time_zone)
  values (v_user, p_endpoint, p_p256dh, p_auth, p_time_zone)
  on conflict (endpoint) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth,
        time_zone = excluded.time_zone, updated_at = now();

  -- Até 10 aparelhos: os usados há mais tempo saem.
  delete from private.push_subscriptions
   where id in (
     select id from private.push_subscriptions
      where user_id = v_user
      order by (endpoint = p_endpoint) desc, updated_at desc, id
      offset 10
   );
end;
$$;

create function public.delete_push_subscription(p_endpoint text)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from private.push_subscriptions
   where endpoint = p_endpoint and user_id = (select auth.uid());
$$;

revoke execute on function public.save_push_subscription, public.delete_push_subscription
  from public, anon;
grant execute on function public.save_push_subscription, public.delete_push_subscription
  to authenticated;

-- ---------------------------------------------------------------------------
-- Para a Edge Function (só a chave secreta do projeto)
-- ---------------------------------------------------------------------------

create function public.push_secret_matches(p_secret text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from vault.decrypted_secrets
     where name = 'push_cron_secret' and decrypted_secret = p_secret
  );
$$;

-- Quem tem aparelho inscrito e quer algum aviso.
create function public.push_targets()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(t), '[]'::jsonb)
    from (
      select p.id as user_id,
             p.notify_reminders as reminders,
             p.notify_daily_summary as summary,
             (array_agg(s.time_zone order by s.updated_at desc))[1] as time_zone,
             jsonb_agg(jsonb_build_object(
               'id', s.id, 'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth
             )) as devices
        from private.push_subscriptions s
        join public.profiles p on p.id = s.user_id
       where p.notify_reminders or p.notify_daily_summary
       group by p.id
    ) t;
$$;

-- Reserva um aviso; false se ele já saiu (ou está saindo).
create function public.claim_notification(
  p_user_id uuid, p_source_id uuid, p_scheduled_for timestamptz
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into private.notification_log (user_id, source_id, scheduled_for)
  values (p_user_id, p_source_id, p_scheduled_for)
  on conflict do nothing;
  return found;
end;
$$;

-- Desfaz a reserva quando nenhum aparelho pôde receber agora.
create function public.release_notification(
  p_user_id uuid, p_source_id uuid, p_scheduled_for timestamptz
)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from private.notification_log
   where user_id = p_user_id
     and source_id is not distinct from p_source_id
     and scheduled_for = p_scheduled_for;
$$;

-- O navegador cancelou a inscrição.
create function public.drop_push_subscription(p_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from private.push_subscriptions where id = p_id;
$$;

revoke execute on function
  public.push_secret_matches, public.push_targets, public.claim_notification,
  public.release_notification, public.drop_push_subscription
  from public, anon, authenticated;
grant execute on function
  public.push_secret_matches, public.push_targets, public.claim_notification,
  public.release_notification, public.drop_push_subscription
  to service_role;

-- ---------------------------------------------------------------------------
-- Agendamento
-- ---------------------------------------------------------------------------

-- Segredo que só o banco conhece: serve apenas para disparar o envio.
select vault.create_secret(
  encode(extensions.gen_random_bytes(32), 'hex'),
  'push_cron_secret',
  'Usado pelo pg_cron para chamar a função send-notifications.'
);

create function private.call_send_notifications()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Sem aparelho inscrito, não há o que enviar.
  if not exists (select 1 from private.push_subscriptions) then
    return;
  end if;
  perform net.http_post(
    url := 'https://oczdengpgagzylrltvaf.supabase.co/functions/v1/send-notifications',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-push-secret',
      (select decrypted_secret from vault.decrypted_secrets where name = 'push_cron_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
end;
$$;
revoke execute on function private.call_send_notifications from public, anon, authenticated;

select cron.schedule(
  'lune-notificacoes', '* * * * *', 'select private.call_send_notifications()'
);

-- O registro só precisa cobrir a janela de atraso do envio (15 minutos).
select cron.schedule(
  'lune-notificacoes-limpeza', '17 7 * * *',
  $$
    delete from private.notification_log where scheduled_for < now() - interval '2 days';
    delete from cron.job_run_details where end_time < now() - interval '7 days';
  $$
);

comment on column public.items.reminder_minutes is
  'Lembrete: quantos minutos antes do horário. Sem horário, conta a partir das 8h do dia.';
