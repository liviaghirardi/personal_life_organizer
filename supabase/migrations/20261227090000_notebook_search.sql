-- Busca no caderno: em português, sem ligar para acentos e por começo de
-- palavra (achar "Programação" digitando "programacao" ou só "progr").

create extension if not exists unaccent with schema extensions;

-- Português com os acentos tirados antes do radical.
create text search configuration public.pt_sem_acento (copy = pg_catalog.portuguese);
alter text search configuration public.pt_sem_acento
  alter mapping for hword, hword_part, word with extensions.unaccent, portuguese_stem;

comment on text search configuration public.pt_sem_acento is
  'Português sem acentos: "Programação" e "programacao" caem no mesmo radical.';

-- A coluna de busca passa a usar a nova configuração (o índice sai junto e volta).
alter table public.notebook_pages drop column search;
alter table public.notebook_pages
  add column search tsvector generated always as (
    setweight(to_tsvector('public.pt_sem_acento'::regconfig, coalesce(title, '')), 'A')
    || setweight(to_tsvector('public.pt_sem_acento'::regconfig, content_text), 'B')
  ) stored;
create index notebook_pages_search_idx on public.notebook_pages using gin (search);

-- ---------------------------------------------------------------------------
-- search_notebook: busca nas páginas de todas as disciplinas ativas.
--   p_query: o que foi digitado (cada palavra vale pelo começo; todas precisam
--            aparecer). Vazio = sem filtro de texto.
--   p_tag:   só páginas com esta etiqueta. null = qualquer uma.
-- Sem texto e sem etiqueta, não devolve nada.
-- O trecho (snippet) marca os termos achados entre ⟦ e ⟧.
-- security invoker: o RLS vale, cada pessoa só acha as próprias páginas.
-- ---------------------------------------------------------------------------
create function public.search_notebook(
  p_query text default '',
  p_tag public.notebook_tag default null,
  p_limit integer default 30
)
returns table (
  id uuid,
  course_id uuid,
  course_name text,
  course_code text,
  course_color text,
  title text,
  tag public.notebook_tag,
  page_date date,
  updated_at timestamptz,
  snippet text
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_words text[];
  v_query tsquery;
begin
  -- Só letras e números viram termos: nada do que foi digitado vira operador.
  select array_agg(w) into v_words
    from (
      select w
        from unnest(regexp_split_to_array(lower(extensions.unaccent(coalesce(p_query, ''))), '[^[:alnum:]]+')) w
       where w <> ''
       limit 8
    ) s;

  if v_words is not null then
    v_query := to_tsquery(
      'public.pt_sem_acento',
      (select string_agg(w || ':*', ' & ') from unnest(v_words) w)
    );
    -- Só palavras vazias ("de", "a"): é como não ter digitado nada.
    if numnode(v_query) = 0 then
      v_query := null;
    end if;
  end if;

  if v_query is null and p_tag is null then
    return;
  end if;

  return query
  with found as (
    select p.id, p.course_id, p.title, p.tag, p.page_date, p.updated_at, p.content_text,
           case when v_query is null then 0 else ts_rank(p.search, v_query) end as rank
      from public.notebook_pages p
      join public.courses c on c.id = p.course_id and c.archived_at is null
     where (v_query is null or p.search @@ v_query)
       and (p_tag is null or p.tag = p_tag)
     order by rank desc, p.updated_at desc
     limit least(greatest(coalesce(p_limit, 30), 1), 100)
  )
  select f.id, f.course_id, c.name, c.code, c.color, f.title, f.tag, f.page_date, f.updated_at,
         case
           when v_query is null then left(f.content_text, 160)
           else ts_headline(
             'public.pt_sem_acento', f.content_text, v_query,
             'StartSel=⟦, StopSel=⟧, MaxWords=24, MinWords=10, ShortWord=2, MaxFragments=1'
           )
         end
    from found f
    join public.courses c on c.id = f.course_id
   order by f.rank desc, f.updated_at desc;
end;
$$;

revoke execute on function public.search_notebook from public, anon;
grant execute on function public.search_notebook to authenticated;
