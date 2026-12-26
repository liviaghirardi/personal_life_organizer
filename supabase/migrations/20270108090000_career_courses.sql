-- Profissional (#56): cursos com progresso e certificado, para o currículo.
--
-- Diferente de practice_courses (meta semanal e registro de prática): aqui
-- fica o que conta para a carreira, do andamento à conclusão.
--
-- O certificado vai para o bucket privado `materials`, em
-- "<user_id>/certificados/...", com as políticas que o bucket já tem.

create table public.career_courses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 200),
  institution text check (char_length(btrim(institution)) between 1 and 200),
  -- Carga horária, em horas.
  hours integer check (hours between 1 and 10000),
  -- Em %. 100 = concluído.
  progress smallint not null default 0 check (progress between 0 and 100),
  completed_on date,
  certificate_path text check (char_length(certificate_path) <= 500),
  -- Nome original do arquivo, para mostrar.
  certificate_name text check (char_length(certificate_name) between 1 and 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint career_courses_completed_needs_100 check (completed_on is null or progress = 100),
  constraint career_courses_certificate_complete
    check ((certificate_path is null) = (certificate_name is null)),
  constraint career_courses_certificate_own_folder
    check (certificate_path is null
      or starts_with(certificate_path, user_id::text || '/certificados/'))
);

comment on table public.career_courses is 'Cursos da carreira: progresso, conclusão e certificado (arquivo no bucket materials).';

create index career_courses_user_idx on public.career_courses (user_id, completed_on desc);

create trigger career_courses_set_updated_at
  before update on public.career_courses
  for each row execute function public.set_updated_at();

alter table public.career_courses enable row level security;
revoke all on public.career_courses from anon;

create policy "Cursos da carreira: ler os próprios" on public.career_courses
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Cursos da carreira: criar os próprios" on public.career_courses
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Cursos da carreira: alterar os próprios" on public.career_courses
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Cursos da carreira: excluir os próprios" on public.career_courses
  for delete to authenticated using ((select auth.uid()) = user_id);
