import { ExternalLink, Plus, Repeat2 } from 'lucide-react'
import { useState } from 'react'
import { type ISODate, weekdayIndex } from '../../lib/dates'
import { Dialog } from '../../ui/Dialog'
import { entryKey } from '../google-calendar/events'
import { CalendarDot } from '../google-calendar/GoogleCalendarList'
import { AREA_LABELS } from '../items/areas'
import { type OpenItemEditor, useItemEditor } from '../items/itemEditorContext'
import { type MonthDay, type MonthEntry, startOf, titleOf } from './month'
import { GoogleLink } from './GoogleLink'
import { AREA_DOT, AREA_STYLE, card } from './styles'
import { DAY_LONG, DAY_SHORT, dayLabel, shortTime } from './week'

/** Quantos itens cabem na célula do dia; o resto vira "+2". */
const SHOWN = 3

const keyOf = (e: MonthEntry) => ('item' in e ? e.item.id : entryKey(e))

function timeOf(e: MonthEntry): string | undefined {
  const start = startOf(e)
  if (!start) return undefined
  // No Google, o horário de verdade, mesmo quando o fim é no dia seguinte.
  const end = 'item' in e ? e.item.end_time : e.event.end_time
  return end ? `${shortTime(start)}–${shortTime(end)}` : shortTime(start)
}

/** O mês inteiro. Cada dia é um botão que abre a lista do que há nele. */
export function MonthView({
  weeks,
  today,
  onWeek,
}: {
  weeks: MonthDay[][]
  today: ISODate
  onWeek: (date: ISODate) => void
}) {
  const [openDate, setOpenDate] = useState<ISODate | null>(null)
  const open = weeks.flat().find((d) => d.date === openDate)
  return (
    <>
      <div className={`${card} overflow-hidden`}>
        <table className="w-full table-fixed border-collapse" aria-labelledby="agenda-titulo">
          <thead>
            <tr>
              {DAY_SHORT.map((d, i) => (
                <th key={d} scope="col" className="py-2.5 text-xs font-normal text-muted">
                  <span aria-hidden="true">{d}</span>
                  <span className="sr-only">{DAY_LONG[i]}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {weeks.map((week) => (
              <tr key={week[0].date}>
                {week.map((day) => (
                  <td
                    key={day.date}
                    className="border-t border-l border-line-soft p-0 align-top first:border-l-0"
                  >
                    <DayCell day={day} isToday={day.date === today} onOpen={setOpenDate} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {open && (
        <DayDialog
          day={open}
          isToday={open.date === today}
          onWeek={onWeek}
          onClose={() => setOpenDate(null)}
        />
      )}
    </>
  )
}

function DayCell({
  day,
  isToday,
  onOpen,
}: {
  day: MonthDay
  isToday: boolean
  onOpen: (date: ISODate) => void
}) {
  const { entries } = day
  const shown = entries.slice(0, SHOWN)
  const more = entries.length - shown.length
  const count =
    entries.length === 0
      ? 'nada marcado'
      : entries.length === 1
        ? '1 item'
        : `${entries.length} itens`
  return (
    <button
      type="button"
      onClick={() => onOpen(day.date)}
      aria-current={isToday ? 'date' : undefined}
      className={`flex h-[74px] w-full flex-col items-center gap-1 px-1 py-1.5 -outline-offset-2 hover:bg-lilac-wash md:h-[124px] md:items-stretch ${
        isToday ? 'bg-today-wash' : day.inMonth ? '' : 'bg-porcelain'
      }`}
    >
      <span className="sr-only">
        {dayLabel(day.date, weekdayIndex(day.date))}
        {isToday && ' (hoje)'}, {count}
      </span>
      <span
        aria-hidden="true"
        className={`flex size-[26px] shrink-0 items-center justify-center rounded-full font-display text-[13px] font-semibold ${
          isToday ? 'bg-plum text-on-accent' : day.inMonth ? '' : 'text-muted'
        }`}
      >
        {Number(day.date.slice(8))}
      </span>
      {/* No celular só cabem pontos; no computador, os nomes. */}
      <span className="flex h-2 items-center gap-1 md:hidden">
        {shown.map((e) => (
          <EntryDot key={keyOf(e)} entry={e} />
        ))}
      </span>
      <span className="hidden min-w-0 flex-col gap-0.5 md:flex">
        {shown.map((e) => (
          <EntryChip key={keyOf(e)} entry={e} />
        ))}
      </span>
      {more > 0 && (
        <span className="text-[11px] leading-none text-muted md:px-1 md:text-left">
          +{more}
          <span className="hidden md:inline"> {more === 1 ? 'item' : 'itens'}</span>
        </span>
      )}
    </button>
  )
}

function EntryDot({ entry: e }: { entry: MonthEntry }) {
  return 'item' in e ? (
    <span
      aria-hidden="true"
      className={`size-2 shrink-0 rounded-full ${AREA_DOT[e.item.area]} ${e.done ? 'opacity-50' : ''}`}
    />
  ) : (
    <CalendarDot color={e.calendar?.color} />
  )
}

function EntryChip({ entry: e }: { entry: MonthEntry }) {
  const start = startOf(e)
  const style = 'item' in e ? AREA_STYLE[e.item.area] : 'border-dashed border-line bg-surface'
  const done = 'item' in e && e.done
  return (
    <span
      className={`flex h-5 items-center gap-1 rounded-md border px-1.5 text-left text-[11px] ${style} ${
        done ? 'text-muted line-through' : ''
      }`}
    >
      {!('item' in e) && <CalendarDot color={e.calendar?.color} />}
      <span className="truncate">
        {start && <span className="text-ink-soft">{shortTime(start)} </span>}
        {titleOf(e)}
      </span>
    </span>
  )
}

/** Tudo o que há no dia. Os do LUNÉ abrem para editar; os do Google, no Google. */
function DayDialog({
  day,
  isToday,
  onWeek,
  onClose,
}: {
  day: MonthDay
  isToday: boolean
  onWeek: (date: ISODate) => void
  onClose: () => void
}) {
  const openEditor = useItemEditor()
  const label = dayLabel(day.date, weekdayIndex(day.date))
  const title = `${label[0].toUpperCase()}${label.slice(1)}${isToday ? ' (hoje)' : ''}`
  // Uma janela por vez: a do dia fecha antes de abrir a do item.
  const edit = (target: Parameters<OpenItemEditor>[0]) => {
    onClose()
    openEditor(target)
  }
  const row = 'flex min-h-12 w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm'
  return (
    <Dialog title={title} onClose={onClose}>
      {day.entries.length === 0 ? (
        <p className="text-sm text-muted">Nada marcado neste dia. Aproveite.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {day.entries.map((e) => (
            <li key={keyOf(e)}>
              {'item' in e ? (
                <button
                  type="button"
                  onClick={() => edit({ item: e.item })}
                  className={`${row} border hover:brightness-[0.98] ${AREA_STYLE[e.item.area]}`}
                >
                  <EntryDot entry={e} />
                  <span className="min-w-0 flex-1">
                    <span
                      className={`block font-medium break-words ${e.done ? 'text-muted line-through' : ''}`}
                    >
                      {e.item.title}
                    </span>{' '}
                    <span className="flex items-center gap-1 text-xs text-ink-soft">
                      {[
                        timeOf(e) ?? 'Dia todo',
                        e.item.area !== 'geral' && AREA_LABELS[e.item.area],
                        e.done && 'Feito',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                      {e.item.rrule && (
                        <>
                          <Repeat2
                            size={11}
                            strokeWidth={1.8}
                            aria-hidden="true"
                            className="shrink-0"
                          />
                          <span className="sr-only">repete</span>
                        </>
                      )}
                    </span>
                  </span>
                </button>
              ) : (
                <GoogleLink entry={e} time={timeOf(e)} className={row} fullText>
                  <EntryDot entry={e} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium break-words">{e.event.title}</span>{' '}
                    <span className="flex items-center gap-1 text-xs text-ink-soft">
                      {[timeOf(e) ?? 'Dia todo', 'Google', e.calendar?.name]
                        .filter(Boolean)
                        .join(' · ')}
                      {e.event.link && (
                        <>
                          <ExternalLink
                            size={11}
                            strokeWidth={1.8}
                            aria-hidden="true"
                            className="shrink-0"
                          />
                          <span className="sr-only">(abre em outra aba)</span>
                        </>
                      )}
                    </span>
                  </span>
                </GoogleLink>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <button
          type="button"
          onClick={() => onWeek(day.date)}
          className="min-h-11 rounded-xl px-4 text-sm font-medium text-plum hover:bg-porcelain"
        >
          Ver a semana
        </button>
        <button
          type="button"
          data-autofocus
          onClick={() => edit({ defaults: { date: day.date } })}
          className="flex min-h-11 items-center gap-2 rounded-xl bg-plum px-4 text-sm font-semibold text-on-accent hover:bg-deep-aubergine"
        >
          <Plus size={16} strokeWidth={2} aria-hidden="true" />
          Novo neste dia
        </button>
      </div>
    </Dialog>
  )
}
