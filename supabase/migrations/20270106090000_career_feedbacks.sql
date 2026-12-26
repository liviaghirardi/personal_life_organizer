-- Profissional (#54): feedbacks recebidos, com autor e data.
--
-- A data vem de hoje por padrão (received_on default current_date) e pode
-- ser corrigida depois, para registrar um feedback de outro dia.

create table public.career_feedbacks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  author text not null check (char_length(btrim(author)) between 1 and 120),
  content text not null check (char_length(btrim(content)) between 1 and 5000),
  received_on date not null default current_date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.career_feedbacks is 'Feedbacks profissionais: quem deu, o que disse e quando.';

create index career_feedbacks_user_date_idx
  on public.career_feedbacks (user_id, received_on desc, created_at desc);

create trigger career_feedbacks_set_updated_at
  before update on public.career_feedbacks
  for each row execute function public.set_updated_at();

alter table public.career_feedbacks enable row level security;
revoke all on public.career_feedbacks from anon;

create policy "Feedbacks: ler os próprios" on public.career_feedbacks
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Feedbacks: criar os próprios" on public.career_feedbacks
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Feedbacks: alterar os próprios" on public.career_feedbacks
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Feedbacks: excluir os próprios" on public.career_feedbacks
  for delete to authenticated using ((select auth.uid()) = user_id);
