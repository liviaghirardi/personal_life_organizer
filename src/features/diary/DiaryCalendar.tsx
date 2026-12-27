import { ChevronLeft, ChevronRight, Star } from 'lucide-react'
import { useState } from 'react'
import type { ISODate } from '../../lib/dates'
import { addMonths, monthLabel, monthOf } from '../finance/finance'
import { calendarDayLabel, calendarWeeks, dayHeading } from './diary'
import { EntryCard } from './EntryCard'
import { useMonthEntries } from './hooks'

const WEEKDAYS = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D']
const arrow =
  'flex size-11 items-center justify-center rounded-xl text-muted hover:bg-porcelain hover:text-plum disabled:opacity-30'

/** O mês com os dias que têm registro, e os registros do dia escolhido. */
export function DiaryCalendar({
  today,
  day,
  onDay,
  selectedId,
  onOpen,
  onWrite,
  writing,
}: {
  today: ISODate
  day: ISODate
  onDay: (day: ISODate) => void
  selectedId: string | null
  onOpen: (id: string) => void
  onWrite: (day: ISODate) => void
  writing: boolean
}) {
  const [month, setMonth] = useState(monthOf(day))
  const entries = useMonthEntries(month)
  const list = entries.data ?? []
  const ofDay = list.filter((e) => e.entry_date === day)

  return (
    <div className="flex flex-col gap-4">
      <section
        aria-label="Calendário do diário"
        className="rounded-card border border-line bg-surface p-3"
      >
        <div className="flex items-center justify-between">
          <button
            type="button"
            aria-label="Mês anterior"
            onClick={() => setMonth(addMonths(month, -1))}
            className={arrow}
          >
            <ChevronLeft size={18} strokeWidth={1.8} aria-hidden="true" />
          </button>
          <p aria-live="polite" className="text-sm font-semibold">
            {monthLabel(month)}
          </p>
          <button
            type="button"
            aria-label="Próximo mês"
            disabled={month >= monthOf(today)}
            onClick={() => setMonth(addMonths(month, 1))}
            className={arrow}
          >
            <ChevronRight size={18} strokeWidth={1.8} aria-hidden="true" />
          </button>
        </div>
        <div aria-hidden="true" className="grid grid-cols-7 text-center text-xs text-muted">
          {WEEKDAYS.map((w, i) => (
            <span key={i} className="py-1">
              {w}
            </span>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-0.5">
          {calendarWeeks(month, list)
            .flat()
            .map((d) =>
              d.inMonth ? (
                <button
                  key={d.date}
                  type="button"
                  disabled={d.date > today && d.count === 0}
                  aria-label={calendarDayLabel(d, today)}
                  aria-pressed={d.date === day}
                  aria-current={d.date === today ? 'date' : undefined}
                  onClick={() => onDay(d.date)}
                  className={`flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-xl text-sm disabled:opacity-40 ${
                    d.date === day
                      ? 'bg-plum font-semibold text-on-accent'
                      : d.count > 0
                        ? 'bg-lilac-wash hover:bg-lavender-mist'
                        : 'hover:bg-porcelain'
                  } ${d.date === today && d.date !== day ? 'font-semibold text-plum' : ''}`}
                >
                  {Number(d.date.slice(8))}
                  <span className="flex h-2.5 items-center">
                    {d.important ? (
                      <Star size={10} aria-hidden="true" className="fill-current" />
                    ) : (
                      d.count > 0 && <span className="size-1.5 rounded-full bg-current" />
                    )}
                  </span>
                </button>
              ) : (
                <span key={d.date} />
              ),
            )}
        </div>
        {entries.isError && (
          <button
            type="button"
            onClick={() => void entries.refetch()}
            className="mt-2 min-h-11 text-left text-sm text-plum"
          >
            Não deu para carregar este mês. Tentar de novo
          </button>
        )}
      </section>

      {monthOf(day) === month && (
        <section aria-label="Registros do dia" className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold">{dayHeading(day, today)}</h2>
          {entries.isPending ? (
            <p role="status" className="text-sm text-muted">
              Carregando…
            </p>
          ) : (
            !entries.isError &&
            ofDay.length === 0 && (
              <p className="text-sm text-muted">Nenhum registro neste dia, e tudo bem.</p>
            )
          )}
          {ofDay.map((e) => (
            <EntryCard
              key={e.id}
              entry={e}
              today={today}
              current={e.id === selectedId}
              onOpen={() => onOpen(e.id)}
            />
          ))}
          {day <= today && (
            <button
              type="button"
              onClick={() => onWrite(day)}
              disabled={writing}
              className="min-h-11 rounded-xl border border-line bg-surface px-4 text-sm font-medium text-plum hover:border-soft-lilac disabled:opacity-60"
            >
              Escrever neste dia
            </button>
          )}
        </section>
      )}
    </div>
  )
}
