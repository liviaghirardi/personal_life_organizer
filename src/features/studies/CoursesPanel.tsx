import { GraduationCap, Plus, TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import type { CourseSummary } from './api'
import { nextPosition } from './contest'
import { SituationBadge } from './CourseBits'
import { CourseForm } from './CourseForm'
import {
  courseAverage,
  formatScore,
  isBelow,
  lastEditLabel,
  pagesLabel,
  situation,
  SITUATION_LABELS,
  STATUS_LABELS,
} from './courses'
import { UpcomingDeadlines } from './DeadlinesSection'
import { useCourses } from './hooks'
import { isSearching, type SearchState } from './notebook'
import { NotebookSearchControls, NotebookSearchResults } from './NotebookSearch'

const card = 'rounded-card border border-line bg-surface'

/**
 * Aba Faculdade: a galeria do caderno (uma capa por disciplina) e, ao lado,
 * os próximos prazos e as médias do semestre.
 */
export function CoursesPanel() {
  const courses = useCourses()
  const [creating, setCreating] = useState(false)
  const open = () => setCreating(true)

  return (
    <>
      {courses.isError ? (
        <div className={`${card} p-5`}>
          <p>Não deu para carregar suas disciplinas agora.</p>
          <button
            type="button"
            onClick={() => void courses.refetch()}
            className="mt-3 min-h-11 font-medium text-plum underline-offset-4 hover:underline"
          >
            Tentar de novo
          </button>
        </div>
      ) : !courses.data ? (
        <p className="text-muted" role="status">
          Carregando suas disciplinas…
        </p>
      ) : courses.data.length === 0 ? (
        <div className={`${card} flex flex-col items-center p-8 text-center`}>
          <GraduationCap size={32} strokeWidth={1.4} aria-hidden="true" className="text-orchid" />
          <p className="mt-3 font-medium">Nenhuma disciplina por aqui ainda.</p>
          <p className="mt-1 mb-4 max-w-sm text-sm text-muted">
            Cadastre as disciplinas do semestre: cada uma ganha uma capa no caderno, e a média
            aparece sozinha quando você lança as notas.
          </p>
          <button
            type="button"
            onClick={open}
            className="flex min-h-11 items-center gap-2 rounded-xl bg-plum px-4 text-sm font-semibold text-on-accent hover:bg-deep-aubergine"
          >
            <Plus size={16} strokeWidth={2} aria-hidden="true" />
            Nova disciplina
          </button>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:items-start">
          <NotebookGallery courses={courses.data} onCreate={open} />
          <div className="flex flex-col gap-4">
            <UpcomingDeadlines />
            <Averages courses={courses.data} />
          </div>
        </div>
      )}
      {creating && (
        <CourseForm
          position={nextPosition(courses.data ?? [])}
          onClose={() => setCreating(false)}
        />
      )}
    </>
  )
}

/** Galeria do caderno: capa com a cor e a sigla, páginas e última edição. */
function NotebookGallery({
  courses,
  onCreate,
}: {
  courses: CourseSummary[]
  onCreate: () => void
}) {
  const [now] = useState(() => new Date())
  const [search, setSearch] = useState<SearchState>({ query: '', tag: null })
  return (
    <section aria-labelledby="caderno-titulo" className="flex flex-col gap-3">
      <h2 id="caderno-titulo" className="font-display text-lg font-semibold">
        Caderno
      </h2>
      <NotebookSearchControls value={search} onChange={setSearch} />
      {isSearching(search) ? (
        <NotebookSearchResults value={search} />
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {courses.map((c) => {
            const count = c.pages[0]?.count ?? 0
            const edited = lastEditLabel(c.last_page[0]?.updated_at ?? null, now)
            const status = c.status !== 'cursando' ? STATUS_LABELS[c.status] : null
            const label = [c.name, pagesLabel(count), edited, status]
              .filter(Boolean)
              .map((part, i) => (i === 0 ? part : part?.toLowerCase()))
              .join(', ')
            return (
              <li key={c.id}>
                <Link
                  to={`/estudos/disciplinas/${c.id}`}
                  aria-label={label}
                  className={`${card} flex h-full flex-col overflow-hidden hover:border-soft-lilac`}
                >
                  <span
                    aria-hidden="true"
                    className="flex h-20 items-end px-3 pb-2 font-display text-2xl font-semibold text-deep-aubergine"
                    style={{ backgroundColor: c.color }}
                  >
                    {c.code || c.name.slice(0, 2).toUpperCase()}
                  </span>
                  <span className="flex flex-1 flex-col gap-0.5 p-3">
                    <span className="leading-snug font-medium">{c.name}</span>
                    <span className="text-xs text-muted">{pagesLabel(count)}</span>
                    {edited && <span className="text-xs text-muted">{edited}</span>}
                    {status && <span className="text-xs text-muted">{status}</span>}
                  </span>
                </Link>
              </li>
            )
          })}
          <li>
            <button
              type="button"
              onClick={onCreate}
              className="flex h-full min-h-36 w-full flex-col items-center justify-center gap-1.5 rounded-card border border-dashed border-soft-lilac text-sm font-medium text-plum hover:bg-lavender-mist/50"
            >
              <Plus size={20} strokeWidth={1.8} aria-hidden="true" />
              Nova disciplina
            </button>
          </li>
        </ul>
      )}
    </section>
  )
}

/** Médias do semestre: uma linha por disciplina, com a situação e o alerta. */
function Averages({ courses }: { courses: CourseSummary[] }) {
  return (
    <section className={`${card} p-5`} aria-labelledby="medias-titulo">
      <h2 id="medias-titulo" className="font-display text-lg font-semibold">
        Médias do semestre
      </h2>
      <ul className="mt-2 flex flex-col divide-y divide-line-soft">
        {courses.map((c) => {
          const passing = Number(c.passing_grade)
          const { average, final } = courseAverage(c.grades)
          const s = situation(c.grades, passing)
          const label = [
            c.name,
            average === null
              ? 'sem notas'
              : `${formatScore(average)} de média ${final ? 'final' : 'até agora'}, ${SITUATION_LABELS[s].toLowerCase()}`,
            isBelow(s) ? `média abaixo de ${formatScore(passing)}` : null,
          ]
            .filter(Boolean)
            .join(', ')
          return (
            <li key={c.id}>
              <Link
                to={`/estudos/disciplinas/${c.id}`}
                aria-label={label}
                className="-mx-2 flex flex-col gap-1 rounded-lg px-2 py-2.5 hover:bg-porcelain"
              >
                <span className="flex items-center gap-3">
                  <span className="min-w-0 flex-1 truncate font-medium">{c.name}</span>
                  <span className="font-display text-lg font-semibold text-plum tabular-nums">
                    {average === null ? '—' : formatScore(average)}
                  </span>
                  <SituationBadge situation={s} />
                </span>
                {isBelow(s) && (
                  <span className="flex items-center gap-1.5 text-xs text-rose-ink">
                    <TriangleAlert size={13} strokeWidth={1.8} aria-hidden="true" />
                    Média abaixo de {formatScore(passing)}
                  </span>
                )}
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
