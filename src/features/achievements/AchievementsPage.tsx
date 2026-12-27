import { ChevronLeft, ChevronRight, Star as StarIcon } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { todayISO } from '../../lib/dates'
import { shortDate } from '../career/feedbacks'
import { addMonths, monthLabel } from '../finance/finance'
import { parseMonth } from '../goals/goals'
import { type Star, starCounts } from './achievements'
import { useMonthStars } from './hooks'

const card = 'rounded-card border border-line bg-surface p-5'
const arrow =
  'flex size-11 items-center justify-center rounded-xl text-muted hover:bg-lavender-mist disabled:opacity-40'

const STAR_COLOR: Record<Star['kind'], string> = {
  meta: 'fill-orchid text-orchid',
  livro: 'fill-rose-dust text-rose-dust',
  habito: 'fill-butter-strong text-butter-strong',
}
const KIND_LABEL: Record<Star['kind'], string> = {
  meta: 'Meta',
  livro: 'Livro',
  habito: 'Hábito',
}

/** Resumo do mês com o mural de conquistas. */
export function AchievementsPage() {
  const [today] = useState(() => todayISO())
  const [params, setParams] = useSearchParams()
  const current = today.slice(0, 7)
  const asked = parseMonth(params.get('mes'), today)
  const month = asked > current ? current : asked
  const { stars, isError, retry, financeNote } = useMonthStars(month, today)
  const label = monthLabel(month)
  const go = (n: number) => setParams({ mes: addMonths(month, n) }, { replace: true })

  return (
    <section aria-labelledby="conquistas-titulo" className="flex flex-col gap-5">
      <div>
        <Link
          to={`/metas?mes=${month}`}
          className="inline-flex min-h-11 items-center gap-1 text-sm text-muted hover:text-plum"
        >
          <ChevronLeft size={16} strokeWidth={1.8} aria-hidden="true" />
          Metas
        </Link>
        <header className="mt-1 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-sm text-muted">Resumo do mês</p>
            <h1
              id="conquistas-titulo"
              aria-live="polite"
              className="mt-1 font-display text-2xl leading-tight font-semibold first-letter:uppercase md:text-3xl"
            >
              {label}
            </h1>
          </div>
          <nav aria-label="Meses" className="flex gap-1">
            <button
              type="button"
              onClick={() => go(-1)}
              aria-label="Mês anterior"
              className={arrow}
            >
              <ChevronLeft size={18} strokeWidth={1.8} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => go(1)}
              disabled={month === current}
              aria-label="Próximo mês"
              className={arrow}
            >
              <ChevronRight size={18} strokeWidth={1.8} aria-hidden="true" />
            </button>
          </nav>
        </header>
      </div>

      {isError ? (
        <div className={card}>
          <p>Não deu para carregar suas conquistas agora.</p>
          <button
            type="button"
            onClick={retry}
            className="mt-3 min-h-11 rounded-xl border border-line px-4 text-sm hover:border-soft-lilac"
          >
            Tentar de novo
          </button>
        </div>
      ) : !stars ? (
        <p role="status" className="text-muted">
          Juntando suas estrelas…
        </p>
      ) : (
        <>
          <Summary stars={stars} isCurrent={month === current} />
          {stars.length > 0 && <Wall stars={stars} />}
          {financeNote && (
            <p className="text-sm text-muted">
              {financeNote === 'locked'
                ? 'As metas ligadas ao Financeiro aparecem quando ele está aberto com seu PIN.'
                : 'Não deu para conferir as metas ligadas ao Financeiro agora.'}
            </p>
          )}
        </>
      )}
    </section>
  )
}

function Summary({ stars, isCurrent }: { stars: Star[]; isCurrent: boolean }) {
  return (
    <div className="rounded-card bg-lilac-wash p-6">
      {stars.length > 0 ? (
        <>
          <p className="font-logo text-2xl leading-tight font-medium italic">
            Olha só o quanto você avançou!
          </p>
          <p className="mt-2 text-sm text-ink-soft">{starCounts(stars).join(' · ')}</p>
        </>
      ) : (
        <>
          <p className="font-logo text-2xl leading-tight font-medium italic">
            {isCurrent ? 'As estrelas chegam no seu tempo.' : 'Um mês mais quieto também conta.'}
          </p>
          <p className="mt-2 text-sm text-ink-soft">
            Terminar um livro, alcançar uma meta ou manter um hábito por 7 vezes seguidas acende uma
            estrela aqui.
          </p>
        </>
      )}
    </div>
  )
}

function Wall({ stars }: { stars: Star[] }) {
  return (
    <section aria-labelledby="mural-titulo" className={card}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h2 id="mural-titulo" className="font-display text-base font-semibold">
          Mural de conquistas
        </h2>
        <p className="text-xs text-muted">pequenas e grandes, todas contam</p>
      </div>
      <ul className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5">
        {stars.map((s) => (
          <li key={s.id}>
            <Link
              to={s.to}
              className="flex h-full flex-col gap-2 rounded-tile border border-line bg-today-wash p-4 hover:border-soft-lilac"
            >
              <StarIcon size={22} aria-hidden="true" className={STAR_COLOR[s.kind]} />
              <span className="text-sm leading-snug font-medium break-words">{s.title}</span>
              <span className="text-xs text-muted">
                {KIND_LABEL[s.kind]} · {shortDate(s.date)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
