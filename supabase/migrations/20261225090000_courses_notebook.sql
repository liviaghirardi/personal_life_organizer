-- Faculdade: disciplinas, notas, páginas do caderno e materiais (arquivos e
-- links), mais o bucket privado `materials` no Storage.
--
-- Mesmo padrão dos concursos: cada tabela filha repete user_id e aponta para
-- a disciplina por (id, user_id), então o banco garante que tudo de uma
-- disciplina é da mesma pessoa e as políticas de RLS ficam simples.

-- ---------------------------------------------------------------------------
-- courses: a disciplina (que também é a "matéria" do caderno).
-- ---------------------------------------------------------------------------
create type public.course_status as enum ('cursando', 'concluida', 'trancada');

create table public.courses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 200),
  -- Sigla mostrada na capa (ex.: "FF").
  code text check (char_length(btrim(code)) between 1 and 10),
  -- Cor da capa no caderno, em hexadecimal (#RRGGBB).
  color text not null default '#E9DDF0' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  teacher text check (char_length(teacher) <= 200),
  -- Horário livre (ex.: "Seg e Qua, 19h–20h40").
  schedule text check (char_length(schedule) <= 200),
  -- Semestre ou período (ex.: "2026.2").
  term text check (char_length(term) <= 50),
  status public.course_status not null default 'cursando',
  -- Média mínima para aprovação, na escala de 0 a 10.
  passing_grade numeric(4, 2) not null default 6 check (passing_grade between 0 and 10),
  position integer not null default 0,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint courses_id_user_unique unique (id, user_id)
);

comment on table public.courses is 'Disciplinas da faculdade; cada uma é também uma matéria do caderno.';

create index courses_user_idx on public.courses (user_id, position) where archived_at is null;
create unique index courses_name_unique
  on public.courses (user_id, lower(btrim(name)))
  where archived_at is null;

create trigger courses_set_updated_at
  before update on public.courses
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- grades: avaliações da disciplina, com peso. A nota fica vazia até sair.
-- ---------------------------------------------------------------------------
create table public.grades (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  course_id uuid not null,
  -- Nome da avaliação (ex.: "P1", "Trabalho final").
  title text not null check (char_length(btrim(title)) between 1 and 100),
  weight numeric(5, 2) not null default 1 check (weight > 0),
  -- Nota de 0 a 10; vazia = ainda não saiu.
  score numeric(4, 2) check (score between 0 and 10),
  -- Dia da avaliação (opcional).
  graded_on date,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint grades_course_fk foreign key (course_id, user_id)
    references public.courses (id, user_id) on delete cascade
);

comment on table public.grades is 'Avaliações de uma disciplina, com peso e nota (0 a 10) para a média.';

create index grades_course_idx on public.grades (course_id, user_id, position);

create trigger grades_set_updated_at
  before update on public.grades
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- notebook_pages: páginas do caderno de cada disciplina (editor Tiptap).
-- ---------------------------------------------------------------------------
create type public.notebook_tag as enum ('aula', 'resumo', 'trabalho');

create table public.notebook_pages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  course_id uuid not null,
  title text not null default 'Sem título' check (char_length(title) <= 300),
  -- Documento do Tiptap (JSON do ProseMirror).
  content jsonb not null default '{"type":"doc","content":[]}'::jsonb
    check (jsonb_typeof(content) = 'object' and octet_length(content::text) <= 2000000),
  -- Texto puro do documento, salvo junto pelo app, para a busca.
  content_text text not null default '' check (char_length(content_text) <= 500000),
  tag public.notebook_tag,
  -- Data da aula ou da anotação.
  page_date date not null default current_date,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  -- Busca por texto em português (#40): título pesa mais que o conteúdo.
  search tsvector generated always as (
    setweight(to_tsvector('portuguese', coalesce(title, '')), 'A')
    || setweight(to_tsvector('portuguese', content_text), 'B')
  ) stored,

  constraint notebook_pages_course_fk foreign key (course_id, user_id)
    references public.courses (id, user_id) on delete cascade
);

comment on table public.notebook_pages is 'Páginas do caderno: documento Tiptap, texto puro para a busca e etiqueta.';

create index notebook_pages_course_idx on public.notebook_pages (course_id, user_id, position);
-- Última edição por disciplina, para a galeria.
create index notebook_pages_user_updated_idx on public.notebook_pages (user_id, updated_at desc);
create index notebook_pages_search_idx on public.notebook_pages using gin (search);

create trigger notebook_pages_set_updated_at
  before update on public.notebook_pages
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- materials: arquivos (no bucket `materials`) e links por disciplina.
-- ---------------------------------------------------------------------------
create type public.material_kind as enum ('arquivo', 'link');

create table public.materials (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  course_id uuid not null,
  kind public.material_kind not null,
  title text not null check (char_length(btrim(title)) between 1 and 300),
  -- Link externo (só para kind = 'link').
  url text check (char_length(url) <= 2000 and url ~* '^https?://'),
  -- Caminho no bucket, sempre "<user_id>/..." (só para kind = 'arquivo').
  storage_path text check (char_length(storage_path) <= 1000),
  mime_type text check (char_length(mime_type) <= 200),
  size_bytes bigint check (size_bytes >= 0),
  created_at timestamptz not null default now(),

  constraint materials_kind_fields check (
    (kind = 'link' and url is not null and storage_path is null)
    or (kind = 'arquivo' and storage_path is not null and url is null)
  ),
  constraint materials_storage_path_owner check (
    storage_path is null or storage_path like user_id::text || '/%'
  ),
  constraint materials_storage_path_unique unique (storage_path),
  constraint materials_course_fk foreign key (course_id, user_id)
    references public.courses (id, user_id) on delete cascade
);

comment on table public.materials is 'Materiais da disciplina: arquivos no bucket materials ou links externos.';

create index materials_course_idx on public.materials (course_id, user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- RLS: cada pessoa só lê e escreve os próprios dados.
-- ---------------------------------------------------------------------------
alter table public.courses enable row level security;
alter table public.grades enable row level security;
alter table public.notebook_pages enable row level security;
alter table public.materials enable row level security;

revoke all on public.courses, public.grades, public.notebook_pages, public.materials from anon;

do $$
declare
  t record;
begin
  for t in
    select * from (values
      ('courses', 'Disciplinas'),
      ('grades', 'Notas'),
      ('notebook_pages', 'Páginas do caderno'),
      ('materials', 'Materiais')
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

-- Um material não muda de tipo nem de arquivo: para trocar, exclui e envia outro.
revoke update on public.materials from authenticated;
grant update (title, course_id) on public.materials to authenticated;

-- ---------------------------------------------------------------------------
-- Storage: bucket privado `materials`. Cada pessoa usa só a pasta com o
-- próprio id: "<user_id>/<course_id>/<arquivo>". O app abre os arquivos por
-- URL assinada e apaga o arquivo pela API do Storage ao excluir o material.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit)
values ('materials', 'materials', false, 52428800)
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit;

create policy "Materiais: ler os próprios arquivos"
  on storage.objects for select to authenticated
  using (bucket_id = 'materials' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Materiais: enviar para a própria pasta"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'materials' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Materiais: alterar os próprios arquivos"
  on storage.objects for update to authenticated
  using (bucket_id = 'materials' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'materials' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Materiais: excluir os próprios arquivos"
  on storage.objects for delete to authenticated
  using (bucket_id = 'materials' and (storage.foldername(name))[1] = (select auth.uid())::text);
