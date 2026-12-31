import { CalendarClock, CalendarDays, Plus } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { todayISO } from '../../lib/dates'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { EmptyState } from '../../ui/EmptyState'
import { ProgressBar } from '../../ui/ProgressBar'
import { card, buttonClass } from '../../ui/styles'
import { TabPanel, Tabs } from '../../ui/Tabs'
import type { ContestSummary } from './api'
import { contestProgress, countdown } from './contest'
import { ContestForm } from './ContestForm'
import { ProfessionalPanel } from '../career/ProfessionalPanel'
import { PracticePanel } from '../practice/PracticePanel'
import { CoursesPanel } from './CoursesPanel'
import { useContests } from './hooks'

const TABS = [
  { id: 'faculdade', label: 'Faculdade' },
  { id: 'concursos', label: 'Concursos' },
  { id: 'cursos', label: 'Cursos e inglês' },
  { id: 'profissional', label: 'Profissional' },
] as const
type TabId = (typeof TABS)[number]['id']

export function StudiesPage() {
  const [params, setParams] = useSearchParams()
  const asked = params.get('aba')
  const active: TabId = TABS.some((t) => t.id === asked) ? (asked as TabId) : 'faculdade'

  function select(id: TabId) {
    setParams(id === 'faculdade' ? {} : { aba: id }, { replace: true })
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
        <Tabs id="estudos" label="Tipos de estudo" tabs={TABS} active={active} onSelect={select} />
      </header>

      <TabPanel id="estudos" active={active}>
        {active === 'faculdade' ? (
          <CoursesPanel />
        ) : active === 'concursos' ? (
          <ContestList />
        ) : active === 'cursos' ? (
          <PracticePanel />
        ) : (
          <ProfessionalPanel />
        )}
      </TabPanel>
    </section>
  )
}

function ContestList() {
  const contests = useContests()
  const [creating, setCreating] = useState(false)
  const [today] = useState(() => todayISO())

  const newButton = (
    <Button onClick={() => setCreating(true)}>
      <Plus size={16} strokeWidth={2} aria-hidden="true" />
      Novo concurso
    </Button>
  )

  return (
    <>
      {contests.isError ? (
        <Card>
          <p>Não deu para carregar seus concursos agora.</p>
          <button
            type="button"
            onClick={() => void contests.refetch()}
            className="mt-3 min-h-11 font-medium text-plum underline-offset-4 hover:underline"
          >
            Tentar de novo
          </button>
        </Card>
      ) : !contests.data ? (
        <p className="text-muted" role="status">
          Carregando seus concursos…
        </p>
      ) : contests.data.length === 0 ? (
        <EmptyState icon={CalendarClock} title="Nenhum concurso por aqui ainda." action={newButton}>
          Cadastre o concurso, a data da prova e cole as matérias e os tópicos do edital.
        </EmptyState>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap justify-end gap-2">
            <Link to="/estudos/cronograma" className={buttonClass({ variant: 'secondary' })}>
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
