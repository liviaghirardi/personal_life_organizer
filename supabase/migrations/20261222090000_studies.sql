-- Estudos para concursos: concursos, matérias e tópicos do edital,
-- revisões espaçadas (ligadas a itens da agenda) e registro de questões.
--
-- Cada tabela filha repete user_id e aponta para o pai por (id, user_id):
-- assim o próprio banco garante que tudo de um concurso é da mesma pessoa,
-- sem subconsultas nas políticas de RLS.

-- ---------------------------------------------------------------------------
-- contests: o concurso e a data da prova.
-- ---------------------------------------------------------------------------
create table public.contests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 200),
  -- Órgão e cargo (ex.: "Prefeitura de Itu", "Agente administrativo").
  organization text check (char_length(organization) <= 200),
  role text check (char_length(role) <= 200),
  -- Banca organizadora (ex.: "Vunesp").
  board text check (char_length(board) <= 100),
  exam_date date,
  notice_url text check (char_length(notice_url) <= 2000),
  notes text check (char_length(notes) <= 20000),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint contests_id_user_unique unique (id, user_id)
);

comment on table public.contests is 'Concursos que a pessoa estuda, com a data da prova para a contagem regressiva.';

create index contests_user_idx on public.contests (user_id) where archived_at is null;

create trigger contests_set_updated_at
  before update on public.contests
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- contest_subjects: matérias do edital.
-- ---------------------------------------------------------------------------
create table public.contest_subjects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  contest_id uuid not null,
  name text not null check (char_length(btrim(name)) between 1 and 200),
  -- Peso da matéria na prova (opcional).
  weight numeric(5, 2) check (weight > 0),
  -- Ordem na tela.
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint contest_subjects_id_user_unique unique (id, user_id),
  constraint contest_subjects_contest_fk foreign key (contest_id, user_id)
    references public.contests (id, user_id) on delete cascade
);

comment on table public.contest_subjects is 'Matérias do edital de um concurso.';

create index contest_subjects_contest_idx on public.contest_subjects (contest_id, user_id, position);
create unique index contest_subjects_name_unique
  on public.contest_subjects (contest_id, lower(btrim(name)));

create trigger contest_subjects_set_updated_at
  before update on public.contest_subjects
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- contest_topics: tópicos de cada matéria.
-- ---------------------------------------------------------------------------
create table public.contest_topics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  subject_id uuid not null,
  title text not null check (char_length(btrim(title)) between 1 and 300),
  notes text check (char_length(notes) <= 20000),
  position integer not null default 0,
  -- Dia em que o tópico foi estudado pela primeira vez (base das revisões).
  studied_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint contest_topics_id_user_unique unique (id, user_id),
  -- Usada pelo registro de questões para garantir tópico e matéria coerentes.
  constraint contest_topics_id_subject_unique unique (id, subject_id),
  constraint contest_topics_subject_fk foreign key (subject_id, user_id)
    references public.contest_subjects (id, user_id) on delete cascade
);

comment on table public.contest_topics is 'Tópicos do edital. studied_on marca quando foi estudado e é a base das revisões.';

create index contest_topics_subject_idx on public.contest_topics (subject_id, user_id, position);

create trigger contest_topics_set_updated_at
  before update on public.contest_topics
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- topic_reviews: revisões espaçadas. Cada revisão é um item da agenda
-- (aparece no Hoje e é concluída como qualquer item); esta tabela liga o
-- tópico ao item e guarda o intervalo, para reajustes manterem a distância.
-- ---------------------------------------------------------------------------
alter table public.items add constraint items_id_user_unique unique (id, user_id);

create table public.topic_reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  topic_id uuid not null,
  item_id uuid not null,
  -- Dias depois do estudo: 1, 7 ou 30.
  interval_days smallint not null check (interval_days between 1 and 365),
  created_at timestamptz not null default now(),

  constraint topic_reviews_item_unique unique (item_id),
  constraint topic_reviews_topic_interval_unique unique (topic_id, interval_days),
  constraint topic_reviews_topic_fk foreign key (topic_id, user_id)
    references public.contest_topics (id, user_id) on delete cascade,
  constraint topic_reviews_item_fk foreign key (item_id, user_id)
    references public.items (id, user_id) on delete cascade
);

comment on table public.topic_reviews is 'Liga cada revisão (item da agenda) ao tópico e ao intervalo de 1, 7 ou 30 dias.';

create index topic_reviews_user_idx on public.topic_reviews (user_id);
create index topic_reviews_topic_user_idx on public.topic_reviews (topic_id, user_id);
create index topic_reviews_item_user_idx on public.topic_reviews (item_id, user_id);

-- Excluir o tópico (ou a matéria, ou o concurso) leva junto as revisões da agenda.
create function public.delete_review_item()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  delete from public.items where id = old.item_id;
  return old;
end;
$$;

create trigger topic_reviews_delete_item
  after delete on public.topic_reviews
  for each row execute function public.delete_review_item();

-- ---------------------------------------------------------------------------
-- question_logs: acertos e erros por matéria (e, se quiser, por tópico).
-- ---------------------------------------------------------------------------
create table public.question_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  subject_id uuid not null,
  topic_id uuid,
  logged_on date not null default current_date,
  correct integer not null default 0 check (correct between 0 and 10000),
  wrong integer not null default 0 check (wrong between 0 and 10000),
  -- De onde vieram as questões (ex.: "Simulado Vunesp", "QConcursos").
  source text check (char_length(source) <= 200),
  created_at timestamptz not null default now(),

  constraint question_logs_not_empty check (correct + wrong > 0),
  constraint question_logs_subject_fk foreign key (subject_id, user_id)
    references public.contest_subjects (id, user_id) on delete cascade,
  -- O tópico, se houver, precisa ser da mesma matéria. Excluir o tópico
  -- mantém o registro, só sem tópico.
  constraint question_logs_topic_fk foreign key (topic_id, subject_id)
    references public.contest_topics (id, subject_id) on delete set null (topic_id)
);

comment on table public.question_logs is 'Registro de questões: soma de acertos e erros por matéria e data.';

create index question_logs_user_date_idx on public.question_logs (user_id, logged_on);
create index question_logs_subject_user_idx on public.question_logs (subject_id, user_id, logged_on);
create index question_logs_topic_subject_idx on public.question_logs (topic_id, subject_id)
  where topic_id is not null;

-- ---------------------------------------------------------------------------
-- RLS: cada pessoa só lê e escreve os próprios dados.
-- ---------------------------------------------------------------------------
alter table public.contests enable row level security;
alter table public.contest_subjects enable row level security;
alter table public.contest_topics enable row level security;
alter table public.topic_reviews enable row level security;
alter table public.question_logs enable row level security;

revoke all on public.contests, public.contest_subjects, public.contest_topics,
  public.topic_reviews, public.question_logs from anon;

do $$
declare
  t record;
begin
  for t in
    select * from (values
      ('contests', 'Concursos'),
      ('contest_subjects', 'Matérias'),
      ('contest_topics', 'Tópicos'),
      ('topic_reviews', 'Revisões'),
      ('question_logs', 'Questões')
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

-- A ligação revisão ↔ item não muda: para remarcar, muda-se a data do item.
revoke update on public.topic_reviews from authenticated;
