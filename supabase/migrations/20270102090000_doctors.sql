-- Médicos (#50): especialidades, consultas e retorno periódico na agenda.
--
-- Cada consulta é também um evento da agenda (aparece no dia, com lembrete
-- na véspera). Cada especialidade com intervalo de retorno tem um item
-- "Marcar retorno" na data da última consulta + o intervalo, com lembrete
-- uma semana antes. Os dois itens são mantidos por triggers: criar, mudar ou
-- excluir uma consulta (ou o intervalo) move o lembrete sozinho.
--
-- Excluir um item na agenda não apaga a consulta: só desfaz a ligação.

-- ---------------------------------------------------------------------------
-- doctors: uma especialidade (com o médico, se quiser).
-- ---------------------------------------------------------------------------
create table public.doctors (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  specialty text not null check (char_length(btrim(specialty)) between 1 and 80),
  doctor_name text check (char_length(btrim(doctor_name)) between 1 and 120),
  contact text check (char_length(btrim(contact)) between 1 and 200),
  -- De quantos em quantos meses voltar. Sem intervalo = sem lembrete de retorno.
  interval_months smallint check (interval_months between 1 and 60),
  notes text check (char_length(notes) <= 2000),
  return_item_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint doctors_id_user_unique unique (id, user_id),
  constraint doctors_return_item_fk foreign key (return_item_id, user_id)
    references public.items (id, user_id) on delete set null (return_item_id)
);

comment on table public.doctors is 'Especialidades acompanhadas: médico, contato e intervalo de retorno em meses.';

create index doctors_user_idx on public.doctors (user_id, specialty);
create index doctors_return_item_idx on public.doctors (return_item_id, user_id)
  where return_item_id is not null;

create trigger doctors_set_updated_at
  before update on public.doctors
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- appointments: cada consulta, passada ou marcada.
-- ---------------------------------------------------------------------------
create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  doctor_id uuid not null,
  on_date date not null,
  at_time time,
  notes text check (char_length(notes) <= 2000),
  item_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint appointments_doctor_fk foreign key (doctor_id, user_id)
    references public.doctors (id, user_id) on delete cascade,
  constraint appointments_item_fk foreign key (item_id, user_id)
    references public.items (id, user_id) on delete set null (item_id)
);

comment on table public.appointments is 'Consultas de cada especialidade; cada uma é também um evento da agenda.';

create index appointments_doctor_date_idx on public.appointments (doctor_id, on_date desc);
create index appointments_user_idx on public.appointments (user_id);
create index appointments_item_idx on public.appointments (item_id, user_id)
  where item_id is not null;

create trigger appointments_set_updated_at
  before update on public.appointments
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- RLS: cada pessoa só lê e escreve os próprios dados.
-- ---------------------------------------------------------------------------
alter table public.doctors enable row level security;
alter table public.appointments enable row level security;

revoke all on public.doctors, public.appointments from anon;

do $$
declare
  t record;
begin
  for t in
    select * from (values
      ('doctors', 'Médicos'),
      ('appointments', 'Consultas')
    ) as v (tbl, label)
  loop
    execute format(
      'create policy %I on public.%I for select to authenticated using ((select auth.uid()) = user_id)',
      t.label || ': ler os próprios', t.tbl);
    execute format(
      'create policy %I on public.%I for insert to authenticated with check ((select auth.uid()) = user_id)',
      t.label || ': criar os próprios', t.tbl);
    execute format(
      'create policy %I on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)',
      t.label || ': alterar os próprios', t.tbl);
    execute format(
      'create policy %I on public.%I for delete to authenticated using ((select auth.uid()) = user_id)',
      t.label || ': excluir os próprios', t.tbl);
  end loop;
end $$;

-- As ligações com a agenda são das triggers; o app não mexe nelas.
revoke insert, update on public.doctors from authenticated;
grant insert (specialty, doctor_name, contact, interval_months, notes)
  on public.doctors to authenticated;
grant update (specialty, doctor_name, contact, interval_months, notes)
  on public.doctors to authenticated;

revoke insert, update on public.appointments from authenticated;
grant insert (doctor_id, on_date, at_time, notes) on public.appointments to authenticated;
grant update (on_date, at_time, notes) on public.appointments to authenticated;

-- ---------------------------------------------------------------------------
-- Lembrete de retorno: última consulta + intervalo.
--
-- Roda como dona da função porque grava return_item_id, que o app não pode
-- editar. Só mexe nas especialidades de quem chama.
-- ---------------------------------------------------------------------------
create function public.sync_doctor_return(p_doctor_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_doctor public.doctors;
  v_last date;
  v_due date;
  v_title text;
begin
  select * into v_doctor from public.doctors
   where id = p_doctor_id and user_id = (select auth.uid());
  if not found then
    return;
  end if;

  select max(a.on_date) into v_last from public.appointments a where a.doctor_id = p_doctor_id;

  if v_doctor.interval_months is null or v_last is null then
    if v_doctor.return_item_id is not null then
      update public.doctors set return_item_id = null where id = p_doctor_id;
      delete from public.items where id = v_doctor.return_item_id;
    end if;
    return;
  end if;

  -- 31/01 + 1 mês = 28/02 (ou 29), como no app.
  v_due := (v_last + make_interval(months => v_doctor.interval_months))::date;
  v_title := left('Marcar retorno: ' || btrim(v_doctor.specialty), 300);

  if v_doctor.return_item_id is not null then
    update public.items
       set title = v_title, date = v_due
     where id = v_doctor.return_item_id;
    if found then
      return;
    end if;
  end if;

  insert into public.items (user_id, kind, area, title, date, reminder_minutes)
  values (v_doctor.user_id, 'tarefa', 'saude', v_title, v_due, 7 * 1440)
  returning id into v_doctor.return_item_id;

  update public.doctors set return_item_id = v_doctor.return_item_id where id = p_doctor_id;
end;
$$;

revoke execute on function public.sync_doctor_return(uuid) from public, anon;
grant execute on function public.sync_doctor_return(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Consulta ↔ evento da agenda.
-- ---------------------------------------------------------------------------
create function public.appointment_item_before()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_specialty text;
begin
  select d.specialty into v_specialty from public.doctors d where d.id = new.doctor_id;

  if tg_op = 'INSERT' then
    -- Especialidade de outra pessoa (ou inexistente): a chave estrangeira recusa.
    if v_specialty is null then
      return new;
    end if;
    insert into public.items (user_id, kind, area, title, notes, date, start_time, reminder_minutes)
    values (new.user_id, 'evento', 'saude', left('Consulta: ' || btrim(v_specialty), 300),
      new.notes, new.on_date, new.at_time, 1440)
    returning id into new.item_id;
  elsif new.item_id is not null then
    update public.items
       set date = new.on_date, start_time = new.at_time, end_time = null, notes = new.notes
     where id = new.item_id;
  end if;
  return new;
end;
$$;

create trigger appointments_item_before
  before insert or update of on_date, at_time, notes on public.appointments
  for each row execute function public.appointment_item_before();

create function public.appointment_item_after()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    if old.item_id is not null then
      delete from public.items where id = old.item_id;
    end if;
    perform public.sync_doctor_return(old.doctor_id);
    return null;
  end if;
  perform public.sync_doctor_return(new.doctor_id);
  return null;
end;
$$;

create trigger appointments_item_after
  after insert or delete or update of on_date on public.appointments
  for each row execute function public.appointment_item_after();

-- ---------------------------------------------------------------------------
-- Especialidade ↔ itens da agenda.
-- ---------------------------------------------------------------------------
create function public.doctor_items_after()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    if old.return_item_id is not null then
      delete from public.items where id = old.return_item_id;
    end if;
    return null;
  end if;

  if new.specialty is distinct from old.specialty then
    update public.items i
       set title = left('Consulta: ' || btrim(new.specialty), 300)
      from public.appointments a
     where a.doctor_id = new.id and i.id = a.item_id;
  end if;
  perform public.sync_doctor_return(new.id);
  return null;
end;
$$;

create trigger doctors_items_after
  after update of specialty, interval_months or delete on public.doctors
  for each row execute function public.doctor_items_after();
