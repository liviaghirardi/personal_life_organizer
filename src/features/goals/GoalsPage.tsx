import { ChevronLeft, ChevronRight, Plus, Star } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { todayISO } from '../../lib/dates'
import type { GoalPeriod } from '../../lib/db'
import { addMonths, type MonthKey } from '../finance/finance'
import { GoalForm } from './GoalForm'
import {
  countText,
  type GoalState,
  type GoalWithCheckins,
  monthGoals,
  monthName,
  monthsOf,
  parseMonth,
  yearGoals,
} from './goals'
import { useGoals, useGoalStates } from './hooks'
import { GoalRow } from './parts'

const card = 'rounded-card border border-line bg-surface p-5'
const arrow =
  'flex size-11 items-center justify-center rounded-xl text-muted hover:bg-lavender-mist'

/** Metas e objetivos: as do ano, as do mês e o ano visto de uma vez. */
export function GoalsPage() {
  const [params, setParams] = useSearchParams()
  const month = parseMonth(params.get('mes'), todayISO())
  const year = Number(month.slice(0, 4))
  const goals = useGoals(year)
  const list = goals.data ?? []
  const states = useGoalStates(list)
  const [adding, setAdding] = useState<GoalPeriod | null>(null)
  const go = (to: MonthKey) => setParams({ mes: to }, { replace: true })

  return (
    <section aria-labelledby="metas-titulo" className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-muted">Metas e objetivos</p>
          <h1
            id="metas-titulo"
            className="mt-1 font-display text-2xl leading-tight font-semibold md:text-3xl"
          >
            {[...states.values()].some((s) => s.reached)
              ? `Olha só o quanto você avançou em ${year}`
              : `Seus planos para ${year}`}
          </h1>
        </div>
        <div className="flex items-center gap-1">
          <Link
            to={`/metas/conquistas?mes=${month}`}
            className="mr-2 flex min-h-11 items-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-medium hover:border-soft-lilac"
          >
            <Star size={16} strokeWidth={1.6} aria-hidden="true" className="text-orchid" />
            Conquistas
          </Link>
          <button
            type="button"
            onClick={() => go(addMonths(month, -12))}
            aria-label={`Ver ${year - 1}`}
            className={arrow}
          >
            <ChevronLeft size={18} strokeWidth={1.8} aria-hidden="true" />
          </button>
          <span className="font-medium tabular-nums">{year}</span>
          <button
            type="button"
            onClick={() => go(addMonths(month, 12))}
            aria-label={`Ver ${year + 1}`}
            className={arrow}
          >
            <ChevronRight size={18} strokeWidth={1.8} aria-hidden="true" />
          </button>
        </div>
      </header>

      {goals.isError ? (
        <div className={card}>
          <p>Não deu para carregar suas metas agora.</p>
          <button
            type="button"
            onClick={() => void goals.refetch()}
            className="mt-3 min-h-11 rounded-xl border border-line px-4 text-sm hover:border-soft-lilac"
          >
            Tentar de novo
          </button>
        </div>
      ) : goals.isPending ? (
        <p className="text-muted">Carregando…</p>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 lg:items-start">
            <GoalList
              id="ano"
              title={`Metas de ${year}`}
              goals={yearGoals(list)}
              states={states}
              empty={`Que tal escolher 3 metas para ${year}?`}
              onAdd={() => setAdding('ano')}
            />
            <GoalList
              id="mes"
              title={monthName(month)}
              goals={monthGoals(list, month)}
              states={states}
              empty="O que deixaria este mês com cara de avanço? Uma meta pequena já conta."
              onAdd={() => setAdding('mes')}
            />
          </div>
          <YearView goals={list} states={states} selected={month} onSelect={go} />
        </>
      )}

      {adding && (
        <GoalForm goals={list} period={adding} month={month} onClose={() => setAdding(null)} />
      )}
    </section>
  )
}

type States = Map<string, GoalState>
const statesOf = (goals: GoalWithCheckins[], states: States) =>
  goals.flatMap((g) => states.get(g.id) ?? [])

function GoalList({
  id,
  title,
  goals,
  states,
  empty,
  onAdd,
}: {
  id: string
  title: string
  goals: GoalWithCheckins[]
  states: States
  empty: string
  onAdd: () => void
}) {
  return (
    <section aria-labelledby={`lista-${id}`} className={card}>
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <div>
          <h2 id={`lista-${id}`} className="font-display text-base font-semibold">
            {title}
          </h2>
          <p className="text-xs text-muted">{countText(statesOf(goals, states))}</p>
        </div>
        <button
          type="button"
          onClick={onAdd}
          aria-label={id === 'ano' ? 'Nova meta do ano' : 'Nova meta do mês'}
          className="flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm text-plum hover:bg-porcelain"
        >
          <Plus size={16} strokeWidth={2} aria-hidden="true" />
          Nova meta
        </button>
      </div>
      {goals.length === 0 ? (
        <p className="mt-2 text-sm text-muted">{empty}</p>
      ) : (
        <ul className="mt-1">
          {goals.map((g) => {
            const state = states.get(g.id)
            return state && <GoalRow key={g.id} goal={g} state={state} />
          })}
        </ul>
      )}
    </section>
  )
}

/** Os 12 meses com o que já foi alcançado; tocar num mês abre as metas dele. */
function YearView({
  goals,
  states,
  selected,
  onSelect,
}: {
  goals: GoalWithCheckins[]
  states: States
  selected: MonthKey
  onSelect: (month: MonthKey) => void
}) {
  return (
    <section aria-labelledby="ano-titulo" className={card}>
      <h2 id="ano-titulo" className="font-display text-base font-semibold">
        O ano até aqui
      </h2>
      <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {monthsOf(selected).map((m) => {
          const list = monthGoals(goals, m)
          const reached = list.filter((g) => states.get(g.id)?.reached)
          return (
            <li key={m}>
              <button
                type="button"
                onClick={() => onSelect(m)}
                aria-current={m === selected ? 'true' : undefined}
                className={`flex h-full min-h-24 w-full flex-col gap-1 rounded-tile border p-3 text-left hover:border-soft-lilac ${
                  m === selected ? 'border-plum bg-lilac-wash' : 'border-line'
                }`}
              >
                <span className="text-sm font-medium">{monthName(m)}</span>
                <span className="text-xs text-muted">
                  {list.length === 0 ? 'Sem metas' : `${reached.length} de ${list.length}`}
                </span>
                {reached.map((g) => (
                  <span key={g.id} className="flex items-start gap-1.5 text-xs">
                    <Star
                      size={12}
                      aria-hidden="true"
                      className="mt-0.5 shrink-0 fill-soft-lilac text-soft-lilac"
                    />
                    <span className="line-clamp-2 min-w-0 break-words">{g.title}</span>
                  </span>
                ))}
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
