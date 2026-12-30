import { CalendarClock, CalendarDays, Plus } from 'lucide-react'
import { type KeyboardEvent, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { todayISO } from '../../lib/dates'
import type { ContestSummary } from './api'
import { contestProgress, countdown } from './contest'
import { ContestForm } from './ContestForm'
import { ProfessionalPanel } from '../career/ProfessionalPanel'
import { PracticePanel } from '../practice/PracticePanel'
import { CoursesPanel } from './CoursesPanel'
import { useContests } from './hooks'
import { ProgressBar } from './ProgressBar'

const TABS = [
  { id: 'faculdade', label: 'Faculdade' },
  { id: 'concursos', label: 'Concursos' },
  { id: 'cursos', label: 'Cursos e inglês' },
  { id: 'profissional', label: 'Profissional' },
] as const
type TabId = (typeof TABS)[number]['id']

const card = 'rounded-card border border-line bg-surface'

export function StudiesPage() {
  const [params, setParams] = useSearchParams()
  const asked = params.get('aba')
  const active: TabId = TABS.some((t) => t.id === asked) ? (asked as TabId) : 'faculdade'

  function select(id: TabId) {
    setParams(id === 'faculdade' ? {} : { aba: id }, { replace: true })
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const i = TABS.findIndex((t) => t.id === active)
    const next =
      e.key === 'ArrowRight'
        ? (i + 1) % TABS.length
        : e.key === 'ArrowLeft'
          ? (i - 1 + TABS.length) % TABS.length
          : e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? TABS.length - 1
              : null
    if (next === null) return
    e.preventDefault()
    select(TABS[next].id)
    document.getElementById(`aba-${TABS[next].id}`)?.focus()
  }

  return (
    <section className="flex flex-col gap-5" aria-labelledby="estudos-titulo">
      <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-sm text-muted">Estudos e carreira</p>
          <h1
            id="estudos-titulo"
            className="mt-1 font-display text-2xl leading-tight font-semibold md:text-3xl"
          >
            Um passo de cada vez
          </h1>
        </div>
        <div
          role="tablist"
          aria-label="Tipos de estudo"
          onKeyDown={onKeyDown}
          className="relative -mx-1 flex gap-1 overflow-x-auto rounded-xl bg-lilac-wash p-[3px]"
        >
          {TABS.map((t) => (
            <button
              key={t.id}
              id={`aba-${t.id}`}
              type="button"
              role="tab"
              aria-selected={active === t.id}
              aria-controls={`painel-${t.id}`}
              tabIndex={active === t.id ? 0 : -1}
              onClick={() => select(t.id)}
              className={`min-h-10 shrink-0 rounded-[9px] px-3.5 text-[13px] whitespace-nowrap ${
                active === t.id
                  ? 'bg-surface font-semibold shadow-sm'
                  : 'font-medium text-ink-soft hover:text-deep-aubergine'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </header>

      <div role="tabpanel" id={`painel-${active}`} aria-labelledby={`aba-${active}`}>
        {active === 'faculdade' ? (
          <CoursesPanel />
        ) : active === 'concursos' ? (
          <ContestList />
        ) : active === 'cursos' ? (
          <PracticePanel />
        ) : (
          <ProfessionalPanel />
        )}
      </div>
    </section>
  )
}

function ContestList() {
  const contests = useContests()
  const [creating, setCreating] = useState(false)
  const [today] = useState(() => todayISO())

  const newButton = (
    <button
      type="button"
      onClick={() => setCreating(true)}
      className="flex min-h-11 items-center gap-2 rounded-xl bg-plum px-4 text-sm font-semibold text-on-accent hover:bg-deep-aubergine"
    >
      <Plus size={16} strokeWidth={2} aria-hidden="true" />
      Novo concurso
    </button>
  )

  return (
    <>
      {contests.isError ? (
        <div className={`${card} p-5`}>
          <p>Não deu para carregar seus concursos agora.</p>
          <button
            type="button"
            onClick={() => void contests.refetch()}
            className="mt-3 min-h-11 font-medium text-plum underline-offset-4 hover:underline"
          >
            Tentar de novo
          </button>
        </div>
      ) : !contests.data ? (
        <p className="text-muted" role="status">
          Carregando seus concursos…
        </p>
      ) : contests.data.length === 0 ? (
        <div className={`${card} flex flex-col items-center p-8 text-center`}>
          <CalendarClock size={32} strokeWidth={1.4} aria-hidden="true" className="text-orchid" />
          <p className="mt-3 font-medium">Nenhum concurso por aqui ainda.</p>
          <p className="mt-1 mb-4 max-w-sm text-sm text-muted">
            Cadastre o concurso, a data da prova e cole as matérias e os tópicos do edital.
          </p>
          {newButton}
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap justify-end gap-2">
            <Link
              to="/estudos/cronograma"
              className="flex min-h-11 items-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-medium hover:bg-lavender-mist"
            >
              <CalendarDays size={16} strokeWidth={1.6} aria-hidden="true" />
              Cronograma
            </Link>
            {newButton}
          </div>
          <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {contests.data.map((c) => (
              <li key={c.id}>
                <ContestCard contest={c} today={today} />
              </li>
            ))}
          </ul>
        </div>
      )}
      {creating && <ContestForm onClose={() => setCreating(false)} />}
    </>
  )
}

function ContestCard({ contest, today }: { contest: ContestSummary; today: string }) {
  const left = countdown(contest.exam_date, today)
  const p = contestProgress(contest.contest_subjects)
  const details = [contest.organization, contest.role, contest.board].filter(Boolean).join(' · ')
  return (
    <Link
      to={`/estudos/concursos/${contest.id}`}
      className={`${card} flex h-full flex-col gap-4 p-5 hover:border-soft-lilac`}
    >
      <div>
        <h2 className="font-display text-lg leading-snug font-semibold">{contest.name}</h2>
        {details && <p className="mt-0.5 text-sm text-muted">{details}</p>}
      </div>
      <p className={left.kind === 'future' ? 'text-plum' : 'text-sm text-muted'}>
        {left.kind === 'future' ? (
          <>
            <span className="font-display text-3xl font-semibold">{left.days}</span>{' '}
            <span className="text-sm">
              {left.days === 1 ? 'dia para a prova' : 'dias para a prova'}
            </span>
          </>
        ) : left.kind === 'none' ? (
          'Sem data da prova'
        ) : (
          left.text
        )}
      </p>
      <div className="mt-auto">
        <ProgressBar
          progress={p}
          label={
            p.total === 0 ? 'Edital ainda sem tópicos' : `${p.done} de ${p.total} tópicos estudados`
          }
        />
      </div>
    </Link>
  )
}
