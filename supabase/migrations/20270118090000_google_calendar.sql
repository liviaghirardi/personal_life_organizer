-- Google Agenda (#69): envia os eventos do LUNÉ para uma agenda própria no
-- Google. Mão única: o que mudar no Google não volta.
--
-- O acesso ao Google fica no Vault, e as tabelas em `private`, fora da API. O
-- app só pergunta a situação; o resto é da Edge Function `google-calendar`.

create table private.google_connections (
  user_id uuid primary key references auth.users (id) on delete cascade,
  -- Refresh token, no Vault.
  secret_id uuid not null,
  -- Agenda criada pelo LUNÉ; vazia até o primeiro envio.
  calendar_id text,
  time_zone text not null,
  -- version sobe quando um evento muda; synced_version é a última enviada inteira.
  version bigint not null default 1,
  synced_version bigint not null default 0,
  synced_at timestamptz,
  -- O Google recusou o acesso: só a pessoa resolve, conectando de novo.
  needs_reconnect boolean not null default false,
  -- Uma rodada por vez; depois de uma falha, também segura a próxima tentativa.
  locked_until timestamptz,
  created_at timestamptz not null default now()
);
alter table private.google_connections enable row level security;

-- O que já está no Google. Sem chave para items: a linha precisa sobreviver ao
-- item excluído, para o evento ser excluído lá também.
create table private.google_events (
  user_id uuid not null references private.google_connections (user_id) on delete cascade,
  item_id uuid not null,
  hash text not null,
  primary key (user_id, item_id)
);
alter table private.google_events enable row level security;

-- Pedidos de conexão em andamento: ligam a volta do Google a quem pediu.
create table private.google_oauth_states (
  state text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  redirect_uri text not null,
  expires_at timestamptz not null default now() + interval '15 minutes'
);
create index google_oauth_states_user_idx on private.google_oauth_states (user_id);
alter table private.google_oauth_states enable row level security;

-- O acesso sai do Vault junto com a conexão, inclusive quando a conta é excluída.
create function private.drop_google_secret()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from vault.secrets where id = old.secret_id;
  return null;
end;
$$;
create trigger google_connections_drop_secret
  after delete on private.google_connections
  for each row execute function private.drop_google_secret();

-- Marca que há algo a enviar quando um evento é criado, muda ou sai.
create function private.touch_google_connection()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (tg_op <> 'DELETE' and new.kind = 'evento') or (tg_op <> 'INSERT' and old.kind = 'evento') then
    update private.google_connections
       set version = version + 1
     where user_id = coalesce(new.user_id, old.user_id);
  end if;
  return null;
end;
$$;
create trigger items_touch_google_connection
  after insert or delete or update of kind, title, date, start_time, end_time, rrule, archived_at
  on public.items
  for each row execute function private.touch_google_connection();

revoke execute on function private.drop_google_secret, private.touch_google_connection
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Para o app
-- ---------------------------------------------------------------------------
create function public.google_calendar_status()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select jsonb_build_object(
              'connected', true,
              'needs_reconnect', needs_reconnect,
              'pending', version <> synced_version,
              'synced_at', synced_at
            )
       from private.google_connections where user_id = (select auth.uid())),
    '{"connected": false, "needs_reconnect": false, "pending": false, "synced_at": null}'::jsonb
  );
$$;
revoke execute on function public.google_calendar_status from public, anon;
grant execute on function public.google_calendar_status to authenticated;

-- ---------------------------------------------------------------------------
-- Para a Edge Function (só a chave secreta do projeto)
-- ---------------------------------------------------------------------------
create function public.google_start(p_user_id uuid, p_state text, p_redirect_uri text)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from private.google_oauth_states where expires_at < now() or user_id = p_user_id;
  insert into private.google_oauth_states (state, user_id, redirect_uri)
  values (p_state, p_user_id, p_redirect_uri);
$$;

-- Vale uma vez só, e só para quem começou. Devolve o endereço de volta usado.
create function public.google_take_state(p_user_id uuid, p_state text)
returns text
language sql
security definer
set search_path = ''
as $$
  delete from private.google_oauth_states
   where state = p_state and user_id = p_user_id and expires_at > now()
  returning redirect_uri;
$$;

create function public.google_connect(p_user_id uuid, p_refresh_token text, p_time_zone text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_secret uuid;
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = p_time_zone) then
    raise exception 'Fuso horário inválido.' using errcode = '22023';
  end if;
  select secret_id into v_secret
    from private.google_connections where user_id = p_user_id for update;
  if found then
    perform vault.update_secret(v_secret, p_refresh_token);
    update private.google_connections
       set time_zone = p_time_zone, needs_reconnect = false, locked_until = null,
           version = version + 1
     where user_id = p_user_id;
  else
    v_secret := vault.create_secret(
      p_refresh_token, 'google_refresh_token_' || p_user_id, 'Google Agenda do LUNÉ.'
    );
    insert into private.google_connections (user_id, secret_id, time_zone)
    values (p_user_id, v_secret, p_time_zone);
  end if;
end;
$$;

-- Reserva as conexões com algo a enviar (até 20 por rodada).
create function public.google_claim()
returns jsonb
language sql
security definer
set search_path = ''
as $$
  with picked as (
    select user_id from private.google_connections
     where version <> synced_version and not needs_reconnect
       and (locked_until is null or locked_until < now())
     order by synced_at nulls first, user_id
     limit 20
     for update skip locked
  ), claimed as (
    update private.google_connections c
       set locked_until = now() + interval '3 minutes'
      from picked where c.user_id = picked.user_id
    returning c.user_id, c.secret_id, c.calendar_id, c.time_zone, c.version
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'user_id', c.user_id, 'calendar_id', c.calendar_id, 'time_zone', c.time_zone,
           'version', c.version, 'refresh_token', s.decrypted_secret,
           'events', (select coalesce(jsonb_object_agg(e.item_id, e.hash), '{}'::jsonb)
                        from private.google_events e where e.user_id = c.user_id)
         )), '[]'::jsonb)
    from claimed c
    join vault.decrypted_secrets s on s.id = c.secret_id;
$$;

-- p_outcome: 'done' (tudo enviado), 'more' (continua na próxima rodada),
-- 'retry' (falhou: espera 5 minutos) ou 'reconnect' (o Google recusou o acesso).
create function public.google_finish(p_user_id uuid, p_version bigint, p_outcome text)
returns void
language sql
security definer
set search_path = ''
as $$
  update private.google_connections
     set synced_version = case when p_outcome = 'done' then p_version else synced_version end,
         synced_at = case when p_outcome = 'done' then now() else synced_at end,
         needs_reconnect = needs_reconnect or p_outcome = 'reconnect',
         locked_until = case when p_outcome = 'retry' then now() + interval '5 minutes' end
   where user_id = p_user_id;
$$;

-- Agenda nova: nada foi enviado para ela ainda.
create function public.google_set_calendar(p_user_id uuid, p_calendar_id text)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from private.google_events where user_id = p_user_id;
  update private.google_connections set calendar_id = p_calendar_id where user_id = p_user_id;
$$;

-- p_hash vazio: o evento saiu do Google.
create function public.google_save_event(p_user_id uuid, p_item_id uuid, p_hash text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_hash is null then
    delete from private.google_events where user_id = p_user_id and item_id = p_item_id;
  else
    insert into private.google_events (user_id, item_id, hash)
    values (p_user_id, p_item_id, p_hash)
    on conflict (user_id, item_id) do update set hash = excluded.hash;
  end if;
end;
$$;

create function public.google_connection(p_user_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('calendar_id', c.calendar_id, 'refresh_token', s.decrypted_secret)
    from private.google_connections c
    join vault.decrypted_secrets s on s.id = c.secret_id
   where c.user_id = p_user_id;
$$;

create function public.google_disconnect(p_user_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from private.google_connections where user_id = p_user_id;
$$;

revoke execute on function
  public.google_start, public.google_take_state, public.google_connect, public.google_claim,
  public.google_finish, public.google_set_calendar, public.google_save_event,
  public.google_connection, public.google_disconnect
  from public, anon, authenticated;
grant execute on function
  public.google_start, public.google_take_state, public.google_connect, public.google_claim,
  public.google_finish, public.google_set_calendar, public.google_save_event,
  public.google_connection, public.google_disconnect
  to service_role;

-- ---------------------------------------------------------------------------
-- Agendamento: só chama a função quando há algo a enviar.
-- ---------------------------------------------------------------------------
create function private.call_google_calendar()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from private.google_connections
     where version <> synced_version and not needs_reconnect
       and (locked_until is null or locked_until < now())
  ) then
    return;
  end if;
  perform net.http_post(
    url := 'https://oczdengpgagzylrltvaf.supabase.co/functions/v1/google-calendar',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-push-secret',
      (select decrypted_secret from vault.decrypted_secrets where name = 'push_cron_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000
  );
end;
$$;
revoke execute on function private.call_google_calendar from public, anon, authenticated;

select cron.schedule('lune-google-agenda', '* * * * *', 'select private.call_google_calendar()');
