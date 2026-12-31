import {
  CalendarCheck,
  Check,
  ChevronRight,
  Inbox,
  ListTodo,
  Plus,
  Repeat2,
  Star,
} from 'lucide-react'
import { type ReactNode, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { todayISO, weekdayIndex } from '../../lib/dates'
import type { Item } from '../../lib/db'
import { RenderLater } from '../../ui/RenderLater'
import { celebrate } from '../../ui/celebrate'
import { useToast } from '../../ui/useToast'
import { addMonths, monthLabel } from '../finance/finance'
import { entryKey, type GoogleEntry } from '../google-calendar/events'
import { CalendarDot } from '../google-calendar/GoogleCalendarList'
import { useGoogleEntries } from '../google-calendar/hooks'
import { useInbox } from '../inbox/hooks'
import { AREA_LABELS, AREA_PATHS } from '../items/areas'
import { useCompletions, useItems, useToggleCompletion, useUpdateItem } from '../items/hooks'
import { useItemEditor } from '../items/itemEditorContext'
import { describeRepeat, type Occurrence, parseRRule } from '../items/recurrence'
import { buildHabitWeek, type HabitWeek } from '../habits/stats'
import { useMe } from '../settings/hooks'
import { PracticeWeekCard } from '../practice/PracticeWeekCard'
import { Leftovers } from './LeftoversCard'
import { buildOverview, dayMessage, MAX_PRIORITIES, type Overview, weekRange } from './today'

const longDate = new Intl.DateTimeFormat('pt-BR', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
})
const WEEK_LETTERS = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D']
const WEEK_NAMES = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo']

const card = 'rounded-card border-line border bg-surface p-5'

export function OverviewPage() {
  const { name } = useMe()
  const [today] = useState(() => todayISO())
  const [dateLabel] = useState(() => longDate.format(new Date()))
  const range = useMemo(() => weekRange(today), [today])
  const items = useItems()
  const completions = useCompletions(range)
  const google = useGoogleEntries(today, today)

  const overview = useMemo(
    () =>
      items.data && completions.data
        ? buildOverview(items.data, completions.data, today, google.entries)
        : null,
    [items.data, completions.data, today, google.entries],
  )

  const habits = useMemo(
    () =>
      items.data && completions.data
        ? buildHabitWeek(items.data, completions.data, range.from, today)
        : null,
    [items.data, completions.data, range.from, today],
  )

  const nameMark = (text: string) => (
    <span className="shadow-[inset_0_-7px_0_var(--color-rose-dust)]">{text}</span>
  )

  return (
    <section className="flex flex-col gap-5">
      <header className="relative">
        <NewItemButton today={today} />
        <p className="text-sm text-muted first-letter:uppercase">{dateLabel}</p>
        <h1 className="mt-1 font-display text-2xl leading-tight font-semibold md:text-3xl">
          <span className="md:hidden">
            Vamos organizar seu dia{name && <>, {nameMark(name)}</>}?
          </span>
          <span className="hidden md:inline">
            Que bom ter você por aqui{name && <>, {nameMark(name)}</>}.
          </span>
        </h1>
        {overview && <p className="mt-2 hidden text-muted md:block">{dayMessage(overview)}</p>}
      </header>

      {items.isError || completions.isError ? (
        <div className={card}>
          <p>Não deu para carregar seu dia agora.</p>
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
      ) : !overview || !habits ? (
        <p className="text-muted" role="status">
          Carregando seu dia…
        </p>
      ) : (
        <Dashboard overview={overview} today={today} habits={habits} items={items.data ?? []} />
      )}
    </section>
  )
}

function Dashboard({
  overview,
  today,
  habits,
  items,
}: {
  overview: Overview
  today: string
  habits: HabitWeek
  items: Item[]
}) {
  const inboxCount = useInbox().data?.length ?? 0
  const { day, week } = overview

  return (
    <>
      {/* Celular: indicadores rápidos */}
      <div className="grid grid-cols-3 gap-2 md:hidden">
        <StatTile value={`${day.done}/${day.total}`} label="feitos hoje" />
        <StatTile value={week.percent === null ? '–' : `${week.percent}%`} label="da semana" />
        <StatTile
          value={String(inboxCount)}
          label="para organizar"
          to="/caixa-de-entrada"
          ariaLabel={`Caixa de entrada: ${inboxCount} para organizar`}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_1.15fr_1fr]">
        <PrioritiesCard overview={overview} />
        <ScheduleCard overview={overview} />
        <WeekCard overview={overview} today={today} />
      </div>

      <RenderLater>
        {weekdayIndex(today) === 6 && <SundayReviewLink />}
        {Number(today.slice(8)) <= SUMMARY_DAYS && <MonthSummaryLink today={today} />}

        <Leftovers items={items} today={today} />

        <PracticeWeekCard today={today} />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {habits.rows.length > 0 && <HabitsCard habits={habits} today={today} />}
          <div className={`grid gap-4 ${habits.rows.length ? '' : 'sm:col-span-2 sm:grid-cols-2'}`}>
            <SummaryCard
              to="/caixa-de-entrada"
              icon={<Inbox size={20} strokeWidth={1.6} aria-hidden="true" />}
              title="Caixa de entrada"
              value={inboxCount}
              detail={
                inboxCount === 0
                  ? 'Nada esperando por você.'
                  : inboxCount === 1
                    ? '1 captura para organizar'
                    : `${inboxCount} capturas para organizar`
              }
            />
            <SummaryCard
              to="/agenda"
              icon={<ListTodo size={20} strokeWidth={1.6} aria-hidden="true" />}
              title="Tarefas sem dia"
              value={overview.undated}
              detail={
                overview.undated === 0
                  ? 'Todas com dia marcado.'
                  : 'Quando der, escolha um dia para elas.'
              }
            />
          </div>
          <AreasCard overview={overview} />
        </div>
      </RenderLater>
    </>
  )
}

// ------------------------------------------------------------------- blocos

/** No domingo, um convite para fechar a semana. */
/** Nos primeiros dias do mês, o convite para ver o resumo do anterior. */
const SUMMARY_DAYS = 5

function MonthSummaryLink({ today }: { today: string }) {
  const month = addMonths(today.slice(0, 7), -1)
  return (
    <Link
      to={`/metas/conquistas?mes=${month}`}
      className="flex min-h-14 items-center gap-3 rounded-card border border-line bg-surface px-5 py-3 hover:border-soft-lilac"
    >
      <Star size={20} strokeWidth={1.6} aria-hidden="true" className="text-orchid" />
      <span className="flex-1">
        <span className="font-medium">Resumo de {monthLabel(month).split(' ')[0]}</span>
        <span className="block text-sm text-muted">Veja as estrelas que você acendeu.</span>
      </span>
      <ChevronRight size={18} strokeWidth={1.6} aria-hidden="true" className="text-muted" />
    </Link>
  )
}

function SundayReviewLink() {
  return (
    <Link
      to="/revisao"
      className="flex min-h-14 items-center gap-3 rounded-card border border-line bg-surface px-5 py-3 hover:border-soft-lilac"
    >
      <CalendarCheck size={20} strokeWidth={1.6} aria-hidden="true" className="text-orchid" />
      <span className="flex-1">
        <span className="font-medium">Revisão da semana</span>
        <span className="block text-sm text-muted">
          Veja como foi e prepare a próxima, com calma.
        </span>
      </span>
      <ChevronRight size={18} strokeWidth={1.6} aria-hidden="true" className="text-muted" />
    </Link>
  )
}

function StatTile({
  value,
  label,
  to,
  ariaLabel,
}: {
  value: string
  label: string
  to?: string
  ariaLabel?: string
}) {
  const body = (
    <>
      <span className="block text-xl font-medium text-plum">{value}</span>{' '}
      <span className="text-[12px] text-muted">{label}</span>
    </>
  )
  const cls = 'rounded-tile border-line block border bg-surface p-3'
  return to ? (
    <Link to={to} aria-label={ariaLabel} className={`${cls} hover:bg-porcelain`}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  )
}

function CardTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-3 flex items-baseline justify-between gap-3">
      <h2 className="font-display text-[16px] font-semibold">{children}</h2>
      {aside && <span className="text-[12.5px] text-muted">{aside}</span>}
    </div>
  )
}

function PrioritiesCard({ overview }: { overview: Overview }) {
  const { priorities } = overview
  const done = priorities.filter((p) => p.done).length
  return (
    <section className={card} aria-labelledby="prioridades">
      <CardTitle
        aside={
          priorities.length > 0 &&
          `${done} de ${priorities.length} ${done === 1 ? 'feita' : 'feitas'}`
        }
      >
        <span id="prioridades">Prioridades de hoje</span>
      </CardTitle>
      {priorities.length === 0 ? (
        <p className="text-sm text-muted">
          Escolha até {MAX_PRIORITIES} coisas que mais importam hoje: toque na estrela de um item em
          "Hoje".
        </p>
      ) : (
        <ul>
          {priorities.map((o) => (
            <li
              key={o.item.id}
              className="flex min-h-12 items-center gap-3 border-b border-line-soft last:border-b-0"
            >
              <DoneButton occurrence={o} />
              <ItemTitle item={o.item} done={o.done} className="flex-1" />
              <AreaTag area={o.item.area} />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function ScheduleCard({ overview }: { overview: Overview }) {
  const { schedule, google } = overview
  // Dia inteiro primeiro, depois por horário, misturando os dois.
  const rows = [
    ...schedule.map((o) => ({ time: o.item.start_time ?? '', key: o.item.id, item: o })),
    ...google.map((e) => ({ time: e.start_time ?? '', key: entryKey(e), entry: e })),
  ].sort((a, b) => a.time.localeCompare(b.time))
  const priorityCount = overview.priorities.length
  return (
    <section className={card} aria-labelledby="hoje">
      <CardTitle
        aside={
          <Link to="/agenda" className="font-medium text-plum hover:underline">
            Abrir agenda
          </Link>
        }
      >
        <span id="hoje">Hoje</span>
      </CardTitle>
      {rows.length === 0 ? (
        <p className="text-sm text-muted">Nada marcado para hoje. Um dia mais leve também é bom.</p>
      ) : (
        <ol>
          {rows.map((row) =>
            'entry' in row ? (
              <GoogleRow key={row.key} entry={row.entry} />
            ) : (
              <ScheduleRow
                key={row.key}
                occurrence={row.item}
                canPrioritize={row.item.item.is_priority || priorityCount < MAX_PRIORITIES}
              />
            ),
          )}
        </ol>
      )}
    </section>
  )
}

function hhmm(time: string | null) {
  return time ? time.slice(0, 5) : null
}

/** Compromisso do Google: só consulta, e abre lá. */
function GoogleRow({ entry: { event, calendar, start_time } }: { entry: GoogleEntry }) {
  const end = start_time ? hhmm(event.end_time) : null
  return (
    <li className="flex items-start gap-3 py-2">
      <span className="w-16 shrink-0 pt-0.5 text-[13px] whitespace-nowrap text-muted tabular-nums">
        {hhmm(start_time) ?? 'Dia todo'}
      </span>
      <span className="flex h-6 w-6 shrink-0 items-center justify-center">
        <CalendarDot color={calendar?.color} />
      </span>
      <div className="min-w-0 flex-1">
        {event.link ? (
          <a
            href={event.link}
            target="_blank"
            rel="noreferrer"
            className="block min-h-6 leading-snug break-words underline-offset-4 hover:underline"
          >
            {event.title}
            <span className="sr-only"> (abre o Google em outra aba)</span>
          </a>
        ) : (
          <p className="leading-snug break-words">{event.title}</p>
        )}
        <p className="mt-0.5 text-[12.5px] break-words text-muted">
          {['Google', calendar?.name, end && `até ${end}`].filter(Boolean).join(' · ')}
        </p>
      </div>
    </li>
  )
}

function ScheduleRow({
  occurrence: o,
  canPrioritize,
}: {
  occurrence: Occurrence<Item>
  canPrioritize: boolean
}) {
  const update = useUpdateItem()
  const toast = useToast()
  const repeat = parseRRule(o.item.rrule)
  const end = hhmm(o.item.end_time)
  const details = [
    AREA_LABELS[o.item.area] !== 'Geral' ? AREA_LABELS[o.item.area] : null,
    end ? `até ${end}` : null,
  ].filter(Boolean)

  function togglePriority() {
    if (!canPrioritize) {
      toast.show(`Já tem ${MAX_PRIORITIES} prioridades hoje. Que tal tirar uma antes?`)
      return
    }
    update.mutate({ id: o.item.id, changes: { is_priority: !o.item.is_priority } })
  }

  return (
    <li className="flex items-start gap-3 py-2">
      <span className="w-16 shrink-0 pt-0.5 text-[13px] whitespace-nowrap text-muted tabular-nums">
        {hhmm(o.item.start_time) ?? 'Dia todo'}
      </span>
      <DoneButton occurrence={o} />
      <div className="min-w-0 flex-1">
        <ItemTitle item={o.item} done={o.done} className="leading-snug" />
        {(details.length > 0 || repeat) && (
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[12.5px] text-muted">
            {details.join(' · ')}
            {repeat && (
              <span className="inline-flex items-center gap-1">
                <Repeat2 size={13} strokeWidth={1.6} aria-hidden="true" />
                <span className="sr-only">Repete:</span>
                {describeRepeat(repeat, o.item.date)}
              </span>
            )}
          </p>
        )}
      </div>
      <button
        type="button"
        onClick={togglePriority}
        aria-pressed={o.item.is_priority}
        aria-label={`Prioridade: ${o.item.title}`}
        className={`-m-1.5 rounded-lg p-1.5 ${
          o.item.is_priority ? 'text-orchid' : 'text-muted hover:text-orchid'
        }`}
      >
        <Star
          size={18}
          strokeWidth={1.6}
          fill={o.item.is_priority ? 'currentColor' : 'none'}
          aria-hidden="true"
        />
      </button>
    </li>
  )
}

/** Título que abre o item no editor. */
function ItemTitle({ item, done, className }: { item: Item; done: boolean; className: string }) {
  const openEditor = useItemEditor()
  return (
    <button
      type="button"
      onClick={() => openEditor({ item })}
      className={`block min-h-6 text-left underline-offset-4 hover:underline ${className} ${
        done ? 'text-muted line-through' : ''
      }`}
    >
      {item.title}
    </button>
  )
}

function NewItemButton({ today }: { today: string }) {
  const openEditor = useItemEditor()
  return (
    <button
      type="button"
      onClick={() => openEditor({ defaults: { date: today } })}
      className="absolute top-0 right-0 hidden min-h-11 items-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-medium text-plum hover:bg-lavender-mist md:flex"
    >
      <Plus size={16} strokeWidth={1.8} aria-hidden="true" />
      Novo item
    </button>
  )
}

function HabitsCard({ habits, today }: { habits: HabitWeek; today: string }) {
  const shown = habits.rows.slice(0, 4)
  return (
    <section className={card} aria-labelledby="habitos-card">
      <CardTitle
        aside={
          <Link to="/habitos" className="font-medium text-plum hover:underline">
            Ver hábitos
          </Link>
        }
      >
        <span id="habitos-card">Hábitos</span>
      </CardTitle>
      <ul className="flex flex-col gap-3">
        {shown.map((row) => (
          <li key={row.habit.id}>
            <div className="flex justify-between gap-2 text-[13px]">
              <span className="truncate">{row.habit.title}</span>
              <span className="text-muted tabular-nums">
                <span className="sr-only">esta semana: </span>
                {row.weekDone}/{row.weekTotal}
              </span>
            </div>
            <div className="mt-1.5 flex gap-1" aria-hidden="true">
              {row.days.map((d) => (
                <span
                  key={d.date}
                  className={`h-1.5 flex-1 rounded-full ${
                    !d.scheduled
                      ? 'bg-transparent'
                      : d.done
                        ? 'bg-sage-strong'
                        : d.date === today
                          ? 'bg-soft-lilac'
                          : 'bg-line'
                  }`}
                />
              ))}
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

function DoneButton({ occurrence: o }: { occurrence: Occurrence<Item> }) {
  const toggle = useToggleCompletion()
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={o.done}
      aria-label={`${o.item.title}: feito`}
      onClick={(e) => {
        if (!o.done) celebrate(e.currentTarget)
        toggle.mutate({ itemId: o.item.id, occurrenceDate: o.date, done: !o.done })
      }}
      className={`flex size-6 shrink-0 items-center justify-center rounded-full border-[1.5px] transition-colors ${
        o.done ? 'border-orchid bg-orchid text-on-accent' : 'border-orchid hover:bg-lavender-mist'
      }`}
    >
      {o.done && <Check size={14} strokeWidth={2.5} aria-hidden="true" />}
    </button>
  )
}

function AreaTag({ area }: { area: Item['area'] }) {
  if (area === 'geral') return null
  return (
    <span className="rounded-full bg-lavender-mist px-2.5 py-0.5 text-[12px] font-medium text-plum">
      {AREA_LABELS[area]}
    </span>
  )
}

function WeekCard({ overview, today }: { overview: Overview; today: string }) {
  const { week } = overview
  const todayIdx = weekdayIndex(today)
  return (
    <section className={`${card} hidden md:block`} aria-labelledby="semana">
      <CardTitle>
        <span id="semana">Sua semana</span>
      </CardTitle>
      {week.percent === null ? (
        <p className="text-sm text-muted">
          Sua semana ainda está em branco. Quando você marcar dias nos itens, o progresso aparece
          aqui.
        </p>
      ) : (
        <>
          <p>
            <span className="text-4xl font-medium text-plum">{week.percent}%</span>{' '}
            <span className="text-sm text-muted">do que você planejou</span>
          </p>
          <ul className="mt-5 grid grid-cols-7 items-end gap-2" aria-label="Feitos por dia">
            {week.days.map((d, i) => {
              const ratio = d.total ? d.done / d.total : 0
              const isToday = i === todayIdx
              return (
                <li key={d.date} className="flex flex-col items-center gap-2">
                  <span className="sr-only">
                    {WEEK_NAMES[i]}: {d.done} de {d.total} feitos
                  </span>
                  <div className="flex h-24 w-full items-end overflow-hidden rounded-lg bg-line-soft">
                    <div
                      aria-hidden="true"
                      className={`w-full rounded-lg ${isToday ? 'bg-orchid' : 'bg-soft-lilac'}`}
                      style={{ height: ratio > 0 ? `${Math.max(6, ratio * 100)}%` : '0%' }}
                    />
                  </div>
                  <span
                    aria-hidden="true"
                    className={`text-[12px] ${isToday ? 'font-semibold text-deep-aubergine' : 'text-muted'}`}
                  >
                    {WEEK_LETTERS[i]}
                  </span>
                </li>
              )
            })}
          </ul>
        </>
      )}
    </section>
  )
}

function SummaryCard({
  to,
  icon,
  title,
  value,
  detail,
}: {
  to: string
  icon: ReactNode
  title: string
  value: number
  detail: string
}) {
  return (
    <Link to={to} className={`${card} group flex items-center gap-4 hover:bg-porcelain`}>
      <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-lavender-mist text-plum">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-display font-semibold">
          {title} <span className="font-sans font-medium text-plum">· {value}</span>
        </span>
        <span className="block text-sm text-muted">{detail}</span>
      </span>
      <ChevronRight
        size={18}
        strokeWidth={1.6}
        aria-hidden="true"
        className="text-muted group-hover:text-plum"
      />
    </Link>
  )
}

function AreasCard({ overview }: { overview: Overview }) {
  const areas = overview.areasToday.filter((a) => a.area !== 'geral')
  return (
    <section className={card} aria-labelledby="areas-hoje">
      <CardTitle>
        <span id="areas-hoje">Hoje por área</span>
      </CardTitle>
      {areas.length === 0 ? (
        <p className="text-sm text-muted">Nenhum item de módulo para hoje.</p>
      ) : (
        <ul className="flex flex-wrap gap-2">
          {areas.map(({ area, count }) => (
            <li key={area}>
              <Link
                to={AREA_PATHS[area]}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-porcelain px-3 text-sm hover:bg-lavender-mist"
              >
                {AREA_LABELS[area]} <span className="font-medium text-plum">{count}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
