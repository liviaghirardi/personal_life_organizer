import { ChevronLeft, ChevronRight, ExternalLink, Plus, Repeat2 } from 'lucide-react'
import { type CSSProperties, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { addDays, type ISODate, startOfWeek, todayISO, weekdayIndex } from '../../lib/dates'
import type { Item } from '../../lib/db'
import { addMonths, type MonthKey, monthOf } from '../finance/finance'
import { entryKey } from '../google-calendar/events'
import { CalendarDot } from '../google-calendar/GoogleCalendarList'
import { useGoogleEntries } from '../google-calendar/hooks'
import { useCompletions, useItems } from '../items/hooks'
import { useItemEditor } from '../items/itemEditorContext'
import { describeRepeat, type Occurrence, parseRRule } from '../items/recurrence'
import { MonthView } from './MonthView'
import {
  buildMonth,
  monthFromParam,
  monthRange,
  savedView,
  saveView,
  type AgendaView,
} from './month'
import { GoogleLink } from './GoogleLink'
import { AREA_DOT, AREA_STYLE, card, itemLabel } from './styles'
import {
  type AgendaWeek,
  buildWeek,
  DAY_SHORT,
  dayLabel,
  monthGrid,
  monthTitle,
  shortTime,
  type TimedGoogle,
  type TimedOccurrence,
  weekFromParam,
  weekTitle,
} from './week'

/** Altura de uma hora na grade, em px. */
const HOUR_PX = 42
const LABEL_COL = 'grid-cols-[44px_repeat(7,minmax(0,1fr))]'

const VIEWS: { id: AgendaView; label: string }[] = [
  { id: 'semana', label: 'Semana' },
  { id: 'mes', label: 'Mês' },
]

function useNowMinutes() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60_000)
    return () => clearInterval(id)
  }, [])
  return {
    today: todayISO(now),
    minutes: now.getHours() * 60 + now.getMinutes(),
    year: now.getFullYear(),
  }
}

export function AgendaPage() {
  const now = useNowMinutes()
  const [params, setParams] = useSearchParams()
  // O endereço manda; sem nada nele, vale a visão que a pessoa usou por último.
  const view: AgendaView = params.has('mes') ? 'mes' : params.has('semana') ? 'semana' : savedView()
  const inMonth = view === 'mes'
  const monday = weekFromParam(params.get('semana'), now.today)
  const month = monthFromParam(params.get('mes'), now.today)
  const range = useMemo(
    () => (inMonth ? monthRange(month) : { from: monday, to: addDays(monday, 6) }),
    [inMonth, month, monday],
  )
  const items = useItems()
  const completions = useCompletions(range)
  const google = useGoogleEntries(range.from, range.to)
  const openEditor = useItemEditor()

  const ready = items.data !== undefined && completions.data !== undefined
  const week = useMemo(
    () =>
      !inMonth && items.data && completions.data
        ? buildWeek(items.data, completions.data, monday, google.entries)
        : null,
    [inMonth, items.data, completions.data, monday, google.entries],
  )
  const weeks = useMemo(
    () =>
      inMonth && items.data && completions.data
        ? buildMonth(items.data, completions.data, month, google.entries)
        : null,
    [inMonth, items.data, completions.data, month, google.entries],
  )

  const thisWeek = startOfWeek(now.today) === monday
  const thisMonth = monthOf(now.today) === month
  const isNow = inMonth ? thisMonth : thisWeek

  /** O período de hoje fica com o endereço limpo, se for a visão guardada. */
  function showWeek(date: ISODate) {
    const target = startOfWeek(date)
    const clean = target === startOfWeek(now.today) && savedView() === 'semana'
    setParams(clean ? {} : { semana: target })
  }
  function showMonth(target: MonthKey) {
    const clean = target === monthOf(now.today) && savedView() === 'mes'
    setParams(clean ? {} : { mes: target })
  }
  function goToday() {
    if (inMonth) showMonth(monthOf(now.today))
    else showWeek(now.today)
  }
  function move(step: 1 | -1) {
    if (inMonth) showMonth(addMonths(month, step))
    else showWeek(addDays(monday, step * 7))
  }
  function changeView(next: AgendaView) {
    saveView(next)
    if (next === view) return
    // O mês da quinta-feira é o mês "dono" da semana; o dia 4 está sempre numa semana do mês.
    if (next === 'mes') showMonth(monthOf(thisWeek ? now.today : addDays(monday, 3)))
    else showWeek(thisMonth ? now.today : `${month}-04`)
  }

  const navButton =
    'flex size-11 items-center justify-center rounded-xl border border-line bg-surface hover:bg-lavender-mist md:size-10'

  return (
    <section className="flex flex-col gap-5" aria-labelledby="agenda-titulo">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted">Agenda e rotina</p>
          <h1
            id="agenda-titulo"
            className="mt-1 font-display text-2xl leading-tight font-semibold md:text-3xl"
            aria-live="polite"
          >
            {inMonth ? monthTitle(`${month}-01`) : weekTitle(monday, now.year)}
          </h1>
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <div
            role="group"
            aria-label="Ver por"
            className="flex basis-full rounded-xl border border-line bg-surface p-0.5 sm:basis-auto"
          >
            {VIEWS.map((v) => (
              <button
                key={v.id}
                type="button"
                aria-pressed={view === v.id}
                onClick={() => changeView(v.id)}
                className={`min-h-10 flex-1 rounded-[10px] px-3 text-[13px] font-medium md:min-h-9 ${
                  view === v.id ? 'bg-lavender-mist text-plum' : 'text-muted hover:text-plum'
                }`}
              >
                {v.label}
              </button>
            ))}
          </div>
          <nav aria-label={inMonth ? 'Meses' : 'Semanas'} className="flex gap-1">
            <button
              type="button"
              aria-label={inMonth ? 'Mês anterior' : 'Semana anterior'}
              onClick={() => move(-1)}
              className={navButton}
            >
              <ChevronLeft size={16} strokeWidth={1.8} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={goToday}
              aria-current={isNow ? 'date' : undefined}
              className="min-h-11 rounded-xl border border-line bg-surface px-3.5 text-[13px] font-medium hover:bg-lavender-mist md:min-h-10"
            >
              Hoje
            </button>
            <button
              type="button"
              aria-label={inMonth ? 'Próximo mês' : 'Próxima semana'}
              onClick={() => move(1)}
              className={navButton}
            >
              <ChevronRight size={16} strokeWidth={1.8} aria-hidden="true" />
            </button>
          </nav>
          <button
            type="button"
            onClick={() =>
              openEditor({
                defaults: { date: isNow ? now.today : inMonth ? `${month}-01` : monday },
              })
            }
            className="ml-auto flex min-h-11 items-center gap-2 rounded-xl bg-plum px-4 text-sm font-semibold text-on-accent hover:bg-deep-aubergine sm:ml-0 md:min-h-10"
          >
            <Plus size={16} strokeWidth={2} aria-hidden="true" />
            Novo
          </button>
        </div>
      </header>

      {items.isError || completions.isError ? (
        <div className={`${card} p-5`}>
          <p>Não deu para carregar a agenda agora.</p>
          <button
            type="button"
            onClick={() => {
              void items.refetch()
              void completions.refetch()
            }}
            className="mt-3 min-h-11 font-medium text-plum underline-offset-4 hover:underline"
          >
            Tentar de novo
          </button>
        </div>
      ) : !ready ? (
        <p className="text-muted" role="status">
          Carregando a agenda…
        </p>
      ) : (
        <>
          {google.isError && (
            <p className="text-sm text-muted">
              Os compromissos do Google não carregaram agora. O resto da agenda está em dia.
            </p>
          )}
          {weeks && <MonthView weeks={weeks} today={now.today} onWeek={showWeek} />}
          {week && (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_290px]">
              <div className="min-w-0">
                <WeekGrid week={week} today={now.today} nowMinutes={now.minutes} />
              </div>
              <aside className="flex flex-col gap-4" aria-label="Resumo da semana">
                <MiniMonth monday={monday} today={now.today} onPick={showWeek} />
                <RoutineCard routine={week.routine} />
                <UndatedCard undated={week.undated} />
              </aside>
            </div>
          )}
        </>
      )}
    </section>
  )
}

// ------------------------------------------------------------------- grade da semana

function WeekGrid({
  week,
  today,
  nowMinutes,
}: {
  week: AgendaWeek
  today: ISODate
  nowMinutes: number
}) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const todayRef = useRef<HTMLElement>(null)
  const { first, last } = week.hours
  const height = (last - first) * HOUR_PX
  const maxAllDay = Math.max(0, ...week.days.map((d) => d.allDay.length + d.googleAllDay.length))
  const hasToday = week.days.some((d) => d.date === today)

  // No celular a grade rola de lado: começa mostrando o dia de hoje.
  useEffect(() => {
    const box = scrollRef.current
    const col = todayRef.current
    if (box && col && box.scrollWidth > box.clientWidth) box.scrollLeft = col.offsetLeft - 44
  }, [hasToday])

  const hourLabels = []
  for (let h = first; h < last; h += 2) hourLabels.push(h)

  return (
    <div className={`${card} overflow-hidden`}>
      <div ref={scrollRef} className="relative overflow-x-auto">
        <div className={`grid min-w-[720px] ${LABEL_COL} px-3 pt-3.5 pb-4 md:px-4`}>
          {/* Coluna das horas */}
          <div className="sticky left-0 z-10 bg-surface" aria-hidden="true">
            <div className="h-[62px] border-b border-line-soft" />
            {maxAllDay > 0 && (
              <div
                className="flex items-start border-b border-line-soft pt-1.5 text-[11px] leading-tight text-muted"
                style={{ height: allDayHeight(maxAllDay) }}
              >
                Dia todo
              </div>
            )}
            <div className="relative mt-1.5" style={{ height }}>
              {hourLabels.map((h) => (
                <span
                  key={h}
                  className="absolute left-0 -translate-y-1/2 text-[11.5px] font-medium text-muted"
                  style={{ top: (h - first) * HOUR_PX }}
                >
                  {h}h
                </span>
              ))}
            </div>
          </div>

          {week.days.map((day, i) => {
            const isToday = day.date === today
            const headingId = `dia-${day.date}`
            return (
              <section
                key={day.date}
                ref={isToday ? todayRef : undefined}
                aria-labelledby={headingId}
                className={`border-l border-line-soft ${isToday ? 'bg-today-wash' : ''}`}
              >
                <h2
                  id={headingId}
                  className="flex h-[62px] flex-col items-center justify-start border-b border-line-soft pb-2.5"
                >
                  <span className="text-xs font-normal text-muted" aria-hidden="true">
                    {DAY_SHORT[i]}
                  </span>
                  <span
                    aria-hidden="true"
                    className={`mt-1 flex size-[30px] items-center justify-center rounded-full font-display text-sm font-semibold ${
                      isToday ? 'bg-plum text-on-accent' : ''
                    }`}
                  >
                    {Number(day.date.slice(8))}
                  </span>
                  <span className="sr-only">
                    {dayLabel(day.date, i)}
                    {isToday && ' (hoje)'}
                  </span>
                </h2>

                {maxAllDay > 0 && (
                  <ul
                    aria-label="Dia todo"
                    className="flex flex-col gap-1 border-b border-line-soft px-1 py-1.5"
                    style={{ height: allDayHeight(maxAllDay) }}
                  >
                    {day.allDay.map((o) => (
                      <li key={o.item.id}>
                        <AllDayChip occurrence={o} />
                      </li>
                    ))}
                    {day.googleAllDay.map((e) => (
                      <li key={entryKey(e)}>
                        <GoogleLink
                          entry={e}
                          className="flex h-[26px] items-center gap-1.5 rounded-lg px-2 text-xs font-medium"
                        >
                          <CalendarDot color={e.calendar?.color} />
                          <span className="truncate">{e.event.title}</span>
                        </GoogleLink>
                      </li>
                    ))}
                  </ul>
                )}

                <ol
                  className="relative mt-1.5"
                  style={{
                    height,
                    backgroundImage: `repeating-linear-gradient(to bottom, var(--color-line-soft) 0, var(--color-line-soft) 1px, transparent 1px, transparent ${HOUR_PX * 2}px)`,
                    backgroundPositionY: ((first % 2) * HOUR_PX) % (HOUR_PX * 2),
                  }}
                >
                  {day.timed.map((o) =>
                    'item' in o ? (
                      <TimedBlock key={o.item.id} occurrence={o} first={first} />
                    ) : (
                      <GoogleBlock key={entryKey(o)} entry={o} first={first} />
                    ),
                  )}
                  {isToday && nowMinutes >= first * 60 && nowMinutes < last * 60 && (
                    <li
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 z-20 border-t-2 border-orchid"
                      style={{ top: ((nowMinutes - first * 60) / 60) * HOUR_PX }}
                    >
                      <span className="absolute -top-1.5 -left-[5px] size-2.5 rounded-full bg-orchid" />
                    </li>
                  )}
                </ol>
              </section>
            )
          })}
        </div>
      </div>
    </div>
  )
}

function allDayHeight(count: number) {
  return Math.min(count, 4) * 30 + 10
}

function AllDayChip({ occurrence: o }: { occurrence: Occurrence<Item> }) {
  const openEditor = useItemEditor()
  return (
    <button
      type="button"
      onClick={() => openEditor({ item: o.item })}
      aria-label={itemLabel(o)}
      title={o.item.title}
      className={`block h-[26px] w-full truncate rounded-lg border px-2 text-left text-xs font-medium ${
        AREA_STYLE[o.item.area]
      } ${o.done ? 'text-muted line-through' : ''}`}
    >
      {o.item.title}
    </button>
  )
}

function GoogleBlock({ entry: e, first }: { entry: TimedGoogle; first: number }) {
  const { style, blockHeight } = blockBox(e, first)
  // O horário de verdade, mesmo quando o fim é no dia seguinte.
  const time = `${shortTime(e.event.start_time!)}–${shortTime(e.event.end_time!)}`
  return (
    <li className="absolute" style={style}>
      <GoogleLink
        entry={e}
        time={time}
        className="flex size-full flex-col overflow-hidden rounded-[10px] px-2 py-1"
      >
        <span className="text-xs leading-tight font-semibold">{e.event.title}</span>{' '}
        {blockHeight >= 34 && (
          <span className="mt-0.5 flex items-center gap-1 text-[11.5px] leading-tight text-ink-soft">
            <CalendarDot color={e.calendar?.color} />
            {time}
          </span>
        )}{' '}
        {blockHeight >= 50 && (
          <span className="mt-0.5 flex items-center gap-1 text-[11px] leading-tight text-muted">
            Google
            <ExternalLink size={10} strokeWidth={1.8} aria-hidden="true" />
          </span>
        )}
      </GoogleLink>
    </li>
  )
}

/** Posição do bloco na grade. */
function blockBox(o: TimedOccurrence | TimedGoogle, first: number) {
  const blockHeight = Math.max(((o.end - o.start) / 60) * HOUR_PX - 2, 22)
  const width = 100 / o.lanes
  const style: CSSProperties = {
    top: ((o.start - first * 60) / 60) * HOUR_PX,
    height: blockHeight,
    left: `calc(${o.lane * width}% + 3px)`,
    width: `calc(${width}% - 6px)`,
  }
  return { style, blockHeight }
}

function TimedBlock({ occurrence: o, first }: { occurrence: TimedOccurrence; first: number }) {
  const openEditor = useItemEditor()
  const { style, blockHeight } = blockBox(o, first)
  const start = shortTime(o.item.start_time!)
  const time = o.item.end_time ? `${start}–${shortTime(o.item.end_time)}` : start

  return (
    <li className="absolute" style={style}>
      <button
        type="button"
        onClick={() => openEditor({ item: o.item })}
        aria-label={itemLabel(o, time)}
        title={`${o.item.title} · ${time}`}
        className={`flex size-full flex-col overflow-hidden rounded-[10px] border px-2 py-1 text-left hover:brightness-[0.98] ${
          AREA_STYLE[o.item.area]
        }`}
      >
        <span
          className={`text-xs leading-tight font-semibold ${o.done ? 'text-muted line-through' : ''}`}
        >
          {o.item.title}
        </span>{' '}
        {blockHeight >= 34 && (
          <span className="mt-0.5 flex items-center gap-1 text-[11.5px] leading-tight text-ink-soft">
            {time}
            {o.item.rrule && <Repeat2 size={11} strokeWidth={1.8} aria-hidden="true" />}
          </span>
        )}
      </button>
    </li>
  )
}

// ------------------------------------------------------------------- painel lateral

function MiniMonth({
  monday,
  today,
  onPick,
}: {
  monday: ISODate
  today: ISODate
  onPick: (date: ISODate) => void
}) {
  // O mês da quinta-feira é o mês "dono" da semana.
  const anchor = addDays(monday, 3)
  const sunday = addDays(monday, 6)
  const weeks = monthGrid(anchor)
  return (
    <section className={`${card} hidden p-[18px] lg:block`} aria-labelledby="mini-mes">
      <h2 id="mini-mes" className="font-display text-[15px] font-semibold">
        {monthTitle(anchor)}
      </h2>
      <table className="mt-3 w-full table-fixed text-center">
        <thead>
          <tr>
            {['S', 'T', 'Q', 'Q', 'S', 'S', 'D'].map((d, i) => (
              <th key={i} scope="col" className="pb-1 text-[11px] font-normal text-muted">
                <span aria-hidden="true">{d}</span>
                <span className="sr-only">{DAY_SHORT[i].toLowerCase()}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week) => (
            <tr key={week[0].date}>
              {week.map((c) => {
                const inWeek = c.date >= monday && c.date <= sunday
                const isToday = c.date === today
                return (
                  <td key={c.date} className="p-px">
                    <button
                      type="button"
                      onClick={() => onPick(c.date)}
                      aria-label={`Ver a semana de ${dayLabel(c.date, weekdayIndex(c.date))}`}
                      aria-current={isToday ? 'date' : undefined}
                      className={`h-[30px] w-full rounded-lg text-[12.5px] ${
                        isToday
                          ? 'bg-plum font-semibold text-on-accent'
                          : inWeek
                            ? 'bg-lilac-wash'
                            : 'hover:bg-porcelain'
                      } ${c.inMonth || isToday ? '' : 'text-muted'}`}
                    >
                      {Number(c.date.slice(8))}
                    </button>
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}

function RoutineCard({ routine }: { routine: Item[] }) {
  const openEditor = useItemEditor()
  return (
    <section className={`${card} p-[18px]`} aria-labelledby="rotina">
      <h2 id="rotina" className="font-display text-[15px] font-semibold">
        Rotina da semana
      </h2>
      <p className="mb-1.5 text-xs text-muted">Blocos fixos que se repetem</p>
      {routine.length === 0 ? (
        <p className="py-2 text-sm text-muted">
          Nada fixo por aqui ainda. Ao criar um item, escolha quando ele se repete.
        </p>
      ) : (
        <ul>
          {routine.map((item) => (
            <li key={item.id} className="border-b border-line-soft last:border-b-0">
              <button
                type="button"
                onClick={() => openEditor({ item })}
                className="flex min-h-11 w-full items-start gap-2.5 py-2 text-left"
              >
                <span
                  aria-hidden="true"
                  className={`mt-1.5 size-2 shrink-0 rounded-full ${AREA_DOT[item.area]}`}
                />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-[13px]">{item.title}</span>
                  <span className="text-xs text-muted">
                    {describeRepeat(parseRRule(item.rrule), item.date)} ·{' '}
                    {shortTime(item.start_time!)}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function UndatedCard({ undated }: { undated: Item[] }) {
  const openEditor = useItemEditor()
  return (
    <section className={`${card} p-[18px]`} aria-labelledby="sem-dia">
      <h2 id="sem-dia" className="mb-1.5 font-display text-[15px] font-semibold">
        Sem dia definido
      </h2>
      {undated.length === 0 ? (
        <p className="py-2 text-sm text-muted">Tudo tem seu dia. Muito bem!</p>
      ) : (
        <ul>
          {undated.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => openEditor({ item })}
                className="flex min-h-10 w-full items-center gap-2.5 text-left text-[13px] hover:text-plum"
              >
                <span
                  aria-hidden="true"
                  className={`size-2 shrink-0 rounded-full ${AREA_DOT[item.area]}`}
                />
                {item.title}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
