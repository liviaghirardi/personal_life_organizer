import { Search, X } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { Link } from 'react-router'
import type { NotebookTag } from '../../lib/db'
import { CourseCover } from './CourseBits'
import { useNotebookSearch } from './hooks'
import {
  highlightParts,
  pageMeta,
  pageTitle,
  resultsLabel,
  type SearchState,
  TAG_LABELS,
} from './notebook'

const card = 'rounded-card border border-line bg-surface'
const TAGS = Object.keys(TAG_LABELS) as NotebookTag[]

/** Espera a pessoa parar de digitar antes de buscar. */
function useDebounced<T>(value: T, delay = 250): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(t)
  }, [value, delay])
  return debounced
}

/** Campo de busca e filtro por etiqueta do caderno. */
export function NotebookSearchControls({
  value,
  onChange,
}: {
  value: SearchState
  onChange: (next: SearchState) => void
}) {
  const id = useId()
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
      <div className="relative flex-1">
        <label htmlFor={id} className="sr-only">
          Buscar no caderno
        </label>
        <Search
          size={16}
          strokeWidth={1.8}
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted"
        />
        <input
          id={id}
          type="search"
          value={value.query}
          onChange={(e) => onChange({ ...value, query: e.target.value })}
          onKeyDown={(e) => {
            if (e.key === 'Escape' && value.query) {
              e.preventDefault()
              onChange({ ...value, query: '' })
            }
          }}
          maxLength={200}
          placeholder="Buscar em todas as páginas"
          className="min-h-11 w-full rounded-xl border border-line bg-surface pr-10 pl-9 [&::-webkit-search-cancel-button]:hidden"
        />
        {value.query && (
          <button
            type="button"
            onClick={() => onChange({ ...value, query: '' })}
            aria-label="Limpar busca"
            className="absolute top-1/2 right-1 flex size-9 -translate-y-1/2 items-center justify-center rounded-lg text-muted hover:text-plum"
          >
            <X size={16} strokeWidth={1.8} aria-hidden="true" />
          </button>
        )}
      </div>
      <div role="group" aria-label="Filtrar por etiqueta" className="flex flex-wrap gap-1.5">
        {TAGS.map((t) => {
          const on = value.tag === t
          return (
            <button
              key={t}
              type="button"
              aria-pressed={on}
              onClick={() => onChange({ ...value, tag: on ? null : t })}
              className={`min-h-11 rounded-full border px-3.5 text-sm ${
                on
                  ? 'border-plum bg-lavender-mist font-medium text-plum'
                  : 'border-line bg-surface hover:bg-porcelain'
              }`}
            >
              {TAG_LABELS[t]}
            </button>
          )
        })}
      </div>
    </div>
  )
}

/** Resultados da busca: página, disciplina e o trecho com os termos marcados. */
export function NotebookSearchResults({ value }: { value: SearchState }) {
  const query = useDebounced(value.query)
  const results = useNotebookSearch(query, value.tag)
  const list = results.data ?? []

  return (
    <section aria-label="Resultados da busca" className="flex flex-col gap-3">
      <p className="text-sm text-muted" role="status" aria-live="polite">
        {results.isError
          ? 'Não deu para buscar agora. Tente de novo.'
          : results.isPending
            ? 'Buscando…'
            : resultsLabel(list.length)}
      </p>
      {!results.isPending && !results.isError && list.length === 0 && (
        <p className={`${card} p-5 text-sm text-muted`}>
          {query.trim()
            ? `Nenhuma página com "${query.trim()}"${value.tag ? ` e a etiqueta ${TAG_LABELS[value.tag]}` : ''}. Tente outra palavra ou só o começo dela.`
            : `Nenhuma página com a etiqueta ${value.tag ? TAG_LABELS[value.tag] : ''} ainda.`}
        </p>
      )}
      {list.length > 0 && (
        <ul className="flex flex-col gap-2">
          {list.map((r) => {
            const title = pageTitle(r.title)
            return (
              <li key={r.id}>
                <Link
                  to={`/estudos/disciplinas/${r.course_id}?pagina=${r.id}`}
                  className={`${card} flex gap-3 p-4 hover:border-soft-lilac`}
                >
                  <CourseCover
                    course={{ color: r.course_color, code: r.course_code, name: r.course_name }}
                  />
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="font-medium">{title}</span>
                    <span className="text-xs text-muted">
                      {r.course_name} · {pageMeta(r.page_date, r.tag)}
                    </span>
                    {r.snippet && (
                      <span className="mt-1 line-clamp-2 text-sm text-ink-soft">
                        {highlightParts(r.snippet).map((part, i) =>
                          part.hit ? (
                            <mark key={i} className="rounded bg-butter px-0.5 text-deep-aubergine">
                              {part.text}
                            </mark>
                          ) : (
                            <span key={i}>{part.text}</span>
                          ),
                        )}
                      </span>
                    )}
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
