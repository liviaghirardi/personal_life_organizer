-- Perfil de cada usuária do LUNÉ, criado automaticamente no primeiro login.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.profiles is 'Perfil da usuária: nome usado nas saudações e foto.';
comment on column public.profiles.display_name is 'Nome usado nas saudações (ex.: "Vamos organizar seu dia, Lívia?").';

-- RLS: cada usuária só lê e altera o próprio perfil.
alter table public.profiles enable row level security;

create policy "Perfil: ler o próprio"
  on public.profiles for select
  to authenticated
  using ((select auth.uid()) = id);

create policy "Perfil: atualizar o próprio"
  on public.profiles for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- O perfil só nasce pelo gatilho abaixo e só some junto com a conta.
revoke insert, delete on public.profiles from anon, authenticated;
revoke all on public.profiles from anon;

-- Mantém updated_at em dia.
create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Cria o perfil no primeiro login, com o primeiro nome e a foto da conta Google.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name, avatar_url)
  values (
    new.id,
    nullif(split_part(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', ''), ' ', 1), ''),
    coalesce(new.raw_user_meta_data ->> 'avatar_url', new.raw_user_meta_data ->> 'picture')
  );
  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
