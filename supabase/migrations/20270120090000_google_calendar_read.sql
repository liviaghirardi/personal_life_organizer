-- Ler as agendas do Google (#141): os compromissos das outras agendas aparecem
-- no LUNÉ, só para consulta. O envio (#69) continua igual e separado.
--
-- São cópias: quem escreve é só a Edge Function `google-calendar`, que troca
-- tudo a cada leitura. Desligar o Google apaga as cópias junto com a conexão.

alter table private.google_connections
  -- A pessoa aceitou a permissão de leitura (quem conectou antes, ainda não).
  add column can_read boolean not null default false,
  add column read_at timestamptz,
  -- Quando ler de novo; adiantar esta data pede uma leitura agora.
  add column read_due_at timestamptz not null default now(),
  add column read_locked_until timestamptz;

-- ---------------------------------------------------------------------------
-- Cópias
-- ---------------------------------------------------------------------------
create table public.google_calendars (
  user_id uuid not null references private.google_connections (user_id) on delete cascade,
  calendar_id text not null,
  name text not null,
  color text check (color ~ '^#[0-9a-fA-F]{6}$'),
  visible boolean not null default true,
  primary key (user_id, calendar_id)
);
comment on table public.google_calendars is 'Agendas do Google da pessoa, menos a LUNÉ. Só as visíveis são lidas.';

create table public.google_calendar_events (
  user_id uuid not null,
  calendar_id text not null,
  event_id text not null,
  title text not null,
  -- No fuso da conexão. Sem start_time, é de dia inteiro e ends_on é o último dia.
  starts_on date not null,
  start_time time,
  ends_on date not null,
  end_time time,
  link text check (link like 'https://%'),
  primary key (user_id, calendar_id, event_id),
  foreign key (user_id, calendar_id)
    references public.google_calendars (user_id, calendar_id) on delete cascade,
  constraint google_calendar_events_order check (ends_on >= starts_on),
  constraint google_calendar_events_times check ((start_time is null) = (end_time is null))
);
comment on table public.google_calendar_events is 'Compromissos lidos do Google, só para consulta: 30 dias para trás e 12 meses para a frente.';
create index google_calendar_events_period_idx
  on public.google_calendar_events (user_id, starts_on, ends_on);

alter table public.google_calendars enable row level security;
alter table public.google_calendar_events enable row level security;
revoke all on public.google_calendars, public.google_calendar_events from anon, authenticated;
grant select on public.google_calendars, public.google_calendar_events to authenticated;

create policy "Agendas do Google: ler as próprias" on public.google_calendars
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Compromissos do Google: ler os próprios" on public.google_calendar_events
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Conectores: sem acesso" on public.google_calendars
  as restrictive for all to authenticated
  using ((select auth.jwt() ->> 'client_id') is null);
create policy "Conectores: sem acesso" on public.google_calendar_events
  as restrictive for all to authenticated
  using ((select auth.jwt() ->> 'client_id') is null);

-- ---------------------------------------------------------------------------
-- Para o app
-- ---------------------------------------------------------------------------
create or replace function public.google_calendar_status()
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
              'synced_at', synced_at,
              'can_read', can_read,
              'read_at', read_at
            )
       from private.google_connections where user_id = (select auth.uid())),
    '{"connected": false, "needs_reconnect": false, "pending": false, "synced_at": null,
      "can_read": false, "read_at": null}'::jsonb
  );
$$;

-- Desligar uma agenda apaga as cópias dela na hora; ligar pede uma leitura.
create function public.google_show_calendar(p_calendar_id text, p_visible boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.google_calendars set visible = p_visible
   where user_id = (select auth.uid()) and calendar_id = p_calendar_id;
  if not found then
    raise exception 'Agenda não encontrada' using errcode = 'P0002';
  end if;
  if p_visible then
    update private.google_connections set read_due_at = now()
     where user_id = (select auth.uid());
  else
    delete from public.google_calendar_events
     where user_id = (select auth.uid()) and calendar_id = p_calendar_id;
  end if;
end;
$$;
revoke execute on function public.google_show_calendar from public, anon;
grant execute on function public.google_show_calendar to authenticated;

-- ---------------------------------------------------------------------------
-- Para a Edge Function (só a chave secreta do projeto)
-- ---------------------------------------------------------------------------
-- Ganha p_can_read. O padrão mantém funcionando a versão já publicada.
drop function public.google_connect(uuid, text, text);
create function public.google_connect(
  p_user_id uuid, p_refresh_token text, p_time_zone text, p_can_read boolean default false
)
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
           version = version + 1,
           can_read = p_can_read, read_due_at = now(), read_locked_until = null
     where user_id = p_user_id;
    -- Sem a permissão, as cópias ficariam paradas para sempre.
    if not p_can_read then
      delete from public.google_calendars where user_id = p_user_id;
    end if;
  else
    v_secret := vault.create_secret(
      p_refresh_token, 'google_refresh_token_' || p_user_id, 'Google Agenda do LUNÉ.'
    );
    insert into private.google_connections (user_id, secret_id, time_zone, can_read)
    values (p_user_id, v_secret, p_time_zone, p_can_read);
  end if;
end;
$$;

-- Reserva as leituras da vez. A próxima já fica marcada, para um pedido feito
-- durante a leitura não se perder.
create function public.google_claim_reads()
returns jsonb
language sql
security definer
set search_path = ''
as $$
  with picked as (
    select user_id from private.google_connections
     where can_read and not needs_reconnect and read_due_at <= now()
       and (read_locked_until is null or read_locked_until < now())
     order by read_due_at, user_id
     limit 20
     for update skip locked
  ), claimed as (
    update private.google_connections c
       set read_locked_until = now() + interval '3 minutes',
           read_due_at = now() + interval '10 minutes'
      from picked where c.user_id = picked.user_id
    returning c.user_id, c.secret_id, c.calendar_id, c.time_zone
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'user_id', c.user_id, 'calendar_id', c.calendar_id, 'time_zone', c.time_zone,
           'refresh_token', s.decrypted_secret
         )), '[]'::jsonb)
    from claimed c
    join vault.decrypted_secrets s on s.id = c.secret_id;
$$;

-- p_outcome: 'done', 'retry' (tenta em 5 minutos) ou 'reconnect'.
create function public.google_finish_read(p_user_id uuid, p_outcome text)
returns void
language sql
security definer
set search_path = ''
as $$
  update private.google_connections
     set read_at = case when p_outcome = 'done' then now() else read_at end,
         read_due_at = case when p_outcome = 'retry'
           then least(read_due_at, now() + interval '5 minutes') else read_due_at end,
         read_locked_until = case when p_outcome = 'retry' then now() + interval '1 minute' end,
         needs_reconnect = needs_reconnect or p_outcome = 'reconnect'
   where user_id = p_user_id;
$$;

-- Guarda a lista de agendas e devolve os ids das que a pessoa quer ver.
create function public.google_save_calendars(p_user_id uuid, p_calendars jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- A pessoa pode ter desligado o Google no meio da leitura.
  perform 1 from private.google_connections where user_id = p_user_id and can_read for key share;
  if not found then
    return '[]'::jsonb;
  end if;
  delete from public.google_calendars c
   where c.user_id = p_user_id
     and not exists (
       select 1 from jsonb_array_elements(p_calendars) x where x ->> 'id' = c.calendar_id
     );
  insert into public.google_calendars (user_id, calendar_id, name, color)
  select p_user_id, x.id, x.name, x.color
    from jsonb_to_recordset(p_calendars) as x (id text, name text, color text)
  on conflict (user_id, calendar_id) do update set name = excluded.name, color = excluded.color
   where (google_calendars.name, google_calendars.color)
     is distinct from (excluded.name, excluded.color);
  return (select coalesce(jsonb_agg(calendar_id), '[]'::jsonb)
            from public.google_calendars where user_id = p_user_id and visible);
end;
$$;

-- Troca os compromissos de uma agenda pelos que acabaram de ser lidos.
create function public.google_replace_events(p_user_id uuid, p_calendar_id text, p_events jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform 1 from public.google_calendars
   where user_id = p_user_id and calendar_id = p_calendar_id and visible for update;
  if not found then
    return;
  end if;
  delete from public.google_calendar_events where user_id = p_user_id and calendar_id = p_calendar_id;
  insert into public.google_calendar_events
    (user_id, calendar_id, event_id, title, starts_on, start_time, ends_on, end_time, link)
  select p_user_id, p_calendar_id, x.*
    from jsonb_to_recordset(p_events) as x (
      event_id text, title text, starts_on date, start_time time, ends_on date, end_time time,
      link text
    )
  on conflict do nothing;
end;
$$;

revoke execute on function
  public.google_connect, public.google_claim_reads, public.google_finish_read,
  public.google_save_calendars, public.google_replace_events
  from public, anon, authenticated;
grant execute on function
  public.google_connect, public.google_claim_reads, public.google_finish_read,
  public.google_save_calendars, public.google_replace_events
  to service_role;

-- ---------------------------------------------------------------------------
-- O agendamento de cada minuto também chama quando há uma leitura na vez.
-- ---------------------------------------------------------------------------
create or replace function private.call_google_calendar()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from private.google_connections
     where not needs_reconnect
       and (
         (version <> synced_version and (locked_until is null or locked_until < now()))
         or (can_read and read_due_at <= now()
             and (read_locked_until is null or read_locked_until < now()))
       )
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
