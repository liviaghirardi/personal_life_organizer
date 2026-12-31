import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { type FormEvent, useId, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { addDays, type ISODate, startOfWeek, todayISO, weekdayIndex } from '../../lib/dates'
import type { Item, WeeklyReview } from '../../lib/db'
import { celebrate } from '../../ui/celebrate'
import { useToast } from '../../ui/useToast'
import { DAY_LONG, DAY_SHORT, dayLabel, weekFromParam, weekTitle } from '../agenda/week'
import { AREA_LABELS } from '../items/areas'
import { useCompletions, useItems, useToggleCompletion, useUpdateItem } from '../items/hooks'
import { useItemEditor } from '../items/itemEditorContext'
import { Field, field } from '../studies/Field'
import { ProgressBar } from '../studies/ProgressBar'
import {
  useDisableWeeklyReminder,
  useEnableWeeklyReminder,
  useSaveWeeklyReview,
  useWeeklyReminder,
  useWeeklyReview,
} from './hooks'
import { buildWeekReview, movedDate, plannedDays, targetWeek, type WeekReview } from './review'

const card = 'rounded-card border border-line bg-surface p-5'
const cardTitle = 'font-display text-[16px] font-semibold'
const ERROR = 'Não deu para salvar agora. Tente de novo.'

/** Revisão semanal: como foi a semana, o que fica para a próxima e o que importa nela. */
export function ReviewPage() {
  const [today] = useState(() => todayISO())
  const [params, setParams] = useSearchParams()
  const current = startOfWeek(today)
  const asked = weekFromParam(params.get('semana'), today)
  // Semana que ainda não começou não tem o que revisar.
  const monday = asked > current ? current : asked
  const range = useMemo(() => ({ from: monday, to: addDays(monday, 6) }), [monday])
  const items = useItems()
  const completions = useCompletions(range)
  const saved = useWeeklyReview(monday)

  const review = useMemo(
    () =>
      items.data && completions.data
        ? buildWeekReview(items.data, completions.data, monday, today)
        : null,
    [items.data, completions.data, monday, today],
  )

  function goTo(date: ISODate) {
    setParams(date === current ? {} : { semana: date })
  }
  const navButton =
    'flex size-11 items-center justify-center rounded-xl border border-line bg-surface hover:bg-lavender-mist disabled:opacity-40'

  return (
    <section className="flex flex-col gap-5" aria-labelledby="revisao-titulo">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted">Revisão semanal</p>
          <h1
            id="revisao-titulo"
            aria-live="polite"
            className="mt-1 font-display text-2xl leading-tight font-semibold md:text-3xl"
          >
            {weekTitle(monday, Number(today.slice(0, 4)))}
          </h1>
        </div>
        <nav aria-label="Semanas" className="flex gap-1">
          <button
            type="button"
            aria-label="Semana anterior"
            onClick={() => goTo(addDays(monday, -7))}
            className={navButton}
          >
            <ChevronLeft size={16} strokeWidth={1.8} aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Próxima semana"
            disabled={monday === current}
            onClick={() => goTo(addDays(monday, 7))}
            className={navButton}
          >
            <ChevronRight size={16} strokeWidth={1.8} aria-hidden="true" />
          </button>
        </nav>
      </header>

      {items.isError || completions.isError || saved.isError ? (
        <div className={card}>
          <p>Não deu para carregar sua semana agora.</p>
          <button
            type="button"
            onClick={() => {
              void items.refetch()
              void completions.refetch()
              void saved.refetch()
            }}
            className="mt-3 min-h-11 font-medium text-plum underline-offset-4 hover:underline"
          >
            Tentar de novo
          </button>
        </div>
      ) : !review || !items.data || !saved.data ? (
        <p className="text-muted" role="status">
          Carregando sua semana…
        </p>
      ) : (
        <>
          {saved.data.previous?.priorities && (
            <section className={card} aria-labelledby="prioridades-antes">
              <h2 id="prioridades-antes" className={cardTitle}>
                O que você escolheu para esta semana
              </h2>
              <p className="mt-2 break-words whitespace-pre-line">
                {saved.data.previous.priorities}
              </p>
            </section>
          )}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <NumbersCard review={review} />
            <AreasCard review={review} />
          </div>
          <PendingCard review={review} monday={monday} today={today} />
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <ReviewForm key={monday} monday={monday} review={saved.data.current} />
            <NextWeekCard items={items.data} monday={targetWeek(monday, today)} today={today} />
          </div>
        </>
      )}
      <ReminderToggle today={today} />
    </section>
  )
}

function NumbersCard({ review: r }: { review: WeekReview }) {
  return (
    <section className={card} aria-labelledby="numeros-titulo">
      <h2 id="numeros-titulo" className={cardTitle}>
        Sua semana em números
      </h2>
      {r.percent === null ? (
        <p className="mt-2 text-sm text-muted">
          Nada marcado nesta semana. Uma semana mais leve também conta.
        </p>
      ) : (
        <>
          <dl className="mt-3 grid grid-cols-3 gap-3">
            <Stat label={r.done === 1 ? 'concluída' : 'concluídas'} value={String(r.done)} />
            <Stat label={r.pending === 1 ? 'pendente' : 'pendentes'} value={String(r.pending)} />
            <Stat label="do planejado" value={`${r.percent}%`} />
          </dl>
          {r.upcoming > 0 && (
            <p className="mt-3 text-sm text-muted">
              {r.upcoming === 1
                ? 'Mais 1 item está marcado até domingo.'
                : `Mais ${r.upcoming} itens estão marcados até domingo.`}
            </p>
          )}
        </>
      )}
    </section>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col-reverse">
      <dt className="text-[13px] text-muted">{label}</dt>
      <dd className="text-3xl font-medium text-plum tabular-nums">{value}</dd>
    </div>
  )
}

function AreasCard({ review }: { review: WeekReview }) {
  return (
    <section className={card} aria-labelledby="areas-titulo">
      <h2 id="areas-titulo" className={cardTitle}>
        Por área
      </h2>
      {review.areas.length === 0 ? (
        <p className="mt-2 text-sm text-muted">As áreas aparecem quando houver itens na semana.</p>
      ) : (
        <ul className="mt-3 flex flex-col gap-3">
          {review.areas.map((a) => (
            <li key={a.area}>
              <ProgressBar progress={a} label={`${AREA_LABELS[a.area]}: ${a.done} de ${a.total}`} />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function PendingCard({
  review,
  monday,
  today,
}: {
  review: WeekReview
  monday: ISODate
  today: ISODate
}) {
  const update = useUpdateItem()
  const toggle = useToggleCompletion()
  const openEditor = useItemEditor()
  const toast = useToast()
  const [moving, setMoving] = useState(false)
  const { movable } = review
  const fixed = review.pending - movable.length
  // Revisando uma semana que já passou, os pendentes vêm para a semana atual.
  const toCurrent = targetWeek(monday, today) === startOfWeek(today)
  const where = toCurrent ? 'esta semana' : 'a próxima semana'

  async function move(list: Item[]) {
    setMoving(true)
    const results = await Promise.allSettled(
      list.map((i) =>
        update.mutateAsync({
          id: i.id,
          changes: { date: movedDate(i.date ?? today, monday, today) },
        }),
      ),
    )
    setMoving(false)
    const failed = results.filter((r) => r.status === 'rejected').length
    if (failed === 0) {
      toast.show(
        list.length === 1 ? `Foi para ${where}.` : `${list.length} itens foram para ${where}.`,
      )
    } else if (failed === list.length) toast.show(ERROR)
    else toast.show(`${failed} de ${list.length} não foram. Tente de novo.`)
  }

  const action =
    'min-h-11 rounded-xl border border-line bg-surface px-3 text-[13px] font-medium hover:border-soft-lilac disabled:opacity-60'

  return (
    <section className={card} aria-labelledby="pendentes-titulo">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="pendentes-titulo" className={cardTitle}>
          O que ficou pendente
        </h2>
        {movable.length > 1 && (
          <button
            type="button"
            onClick={() => void move(movable)}
            disabled={moving}
            className="min-h-11 rounded-xl bg-plum px-4 text-sm font-medium text-on-accent hover:bg-deep-aubergine disabled:opacity-60"
          >
            Mover tudo para {where}
          </button>
        )}
      </div>
      {movable.length === 0 ? (
        <p className="mt-2 text-sm text-muted">Nenhuma tarefa esperando. Pode respirar.</p>
      ) : (
        <ul className="mt-2">
          {movable.map((item) => (
            <li
              key={item.id}
              className="flex flex-col gap-2 border-b border-line-soft py-3 last:border-b-0 md:flex-row md:items-center"
            >
              <div className="min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => openEditor({ item })}
                  className="max-w-full text-left break-words underline-offset-4 hover:underline"
                >
                  {item.title}
                </button>
                <p className="text-[12.5px] text-muted">
                  {AREA_LABELS[item.area]} · {item.date && DAY_LONG[weekdayIndex(item.date)]}
                </p>
              </div>
              <div
                role="group"
                aria-label={`O que fazer com ${item.title}`}
                className="flex flex-wrap gap-2"
              >
                <button
                  type="button"
                  onClick={() => void move([item])}
                  disabled={moving}
                  className={action}
                >
                  Mover para {where}
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    celebrate(e.currentTarget)
                    toggle.mutate(
                      { itemId: item.id, occurrenceDate: item.date ?? today, done: true },
                      {
                        onSuccess: () => toast.show('Boa! Marcado como feito.'),
                        onError: () => toast.show(ERROR),
                      },
                    )
                  }}
                  disabled={moving}
                  className={action}
                >
                  Já fiz
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {fixed > 0 && (
        <p className="mt-2 text-[13px] text-muted">
          {fixed === 1
            ? '1 pendente é compromisso ou se repete, então fica no próprio dia.'
            : `${fixed} pendentes são compromissos ou se repetem, então ficam no próprio dia.`}
        </p>
      )}
    </section>
  )
}

function ReviewForm({ monday, review }: { monday: ISODate; review: WeeklyReview | null }) {
  const id = useId()
  const [learnings, setLearnings] = useState(review?.learnings ?? '')
  const [priorities, setPriorities] = useState(review?.priorities ?? '')
  const [error, setError] = useState<string | null>(null)
  const save = useSaveWeeklyReview()
  const toast = useToast()

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    try {
      await save.mutateAsync({
        week_start: monday,
        learnings: learnings.trim(),
        priorities: priorities.trim(),
      })
      toast.show('Revisão guardada.')
    } catch {
      setError('Não deu para salvar agora. Confira sua conexão e tente de novo.')
    }
  }

  return (
    <form
      onSubmit={onSubmit}
      aria-labelledby={`${id}-titulo`}
      className={`${card} flex flex-col gap-4`}
    >
      <h2 id={`${id}-titulo`} className={cardTitle}>
        Para guardar
      </h2>
      <Field id={`${id}-learnings`} label="Aprendizados da semana">
        <textarea
          id={`${id}-learnings`}
          value={learnings}
          onChange={(e) => setLearnings(e.target.value)}
          maxLength={5000}
          rows={4}
          className={`${field} py-2`}
        />
      </Field>
      <Field id={`${id}-priorities`} label="Prioridades da próxima semana">
        <textarea
          id={`${id}-priorities`}
          value={priorities}
          onChange={(e) => setPriorities(e.target.value)}
          maxLength={5000}
          rows={4}
          className={`${field} py-2`}
        />
      </Field>
      {error && (
        <p role="alert" className="text-sm text-plum">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={save.isPending}
        className="min-h-11 self-end rounded-xl bg-plum px-5 text-sm font-medium text-on-accent hover:bg-deep-aubergine disabled:opacity-60"
      >
        {save.isPending ? 'Salvando…' : 'Salvar revisão'}
      </button>
    </form>
  )
}

function NextWeekCard({
  items,
  monday,
  today,
}: {
  items: Item[]
  monday: ISODate
  today: ISODate
}) {
  const openEditor = useItemEditor()
  const days = useMemo(() => plannedDays(items, monday), [items, monday])
  const isCurrent = monday === startOfWeek(today)

  return (
    <section className={`${card} self-start`} aria-labelledby="planejar-titulo">
      <h2 id="planejar-titulo" className={cardTitle}>
        {isCurrent ? 'Planejar esta semana' : 'Planejar a próxima semana'}
      </h2>
      <p className="mt-1 text-sm text-muted">Toque num dia para marcar algo nele.</p>
      <ul className="mt-3 grid grid-cols-7 gap-1">
        {days.map((d, i) => (
          <li key={d.date}>
            <button
              type="button"
              onClick={() => openEditor({ defaults: { date: d.date } })}
              className="flex min-h-16 w-full flex-col items-center justify-center rounded-xl border border-line hover:border-soft-lilac"
            >
              <span className="sr-only">
                {`Adicionar em ${dayLabel(d.date, i)} (${d.count} ${d.count === 1 ? 'item' : 'itens'})`}
              </span>
              <span aria-hidden="true" className="text-[10.5px] text-muted">
                {DAY_SHORT[i]}
              </span>
              {d.count > 0 ? (
                <span aria-hidden="true" className="text-lg font-medium text-plum">
                  {d.count}
                </span>
              ) : (
                <Plus size={16} strokeWidth={1.6} aria-hidden="true" className="my-1.5" />
              )}
            </button>
          </li>
        ))}
      </ul>
      <Link
        to={`/agenda?semana=${monday}`}
        className="mt-3 inline-flex min-h-11 items-center text-sm font-medium text-plum underline-offset-4 hover:underline"
      >
        Abrir na agenda
      </Link>
    </section>
  )
}

function ReminderToggle({ today }: { today: ISODate }) {
  const reminder = useWeeklyReminder()
  const enable = useEnableWeeklyReminder()
  const disable = useDisableWeeklyReminder()
  const toast = useToast()
  // Sem saber o estado atual, não oferece a troca.
  if (reminder.data === undefined) return null
  const current = reminder.data

  async function toggle() {
    try {
      if (current) {
        await disable.mutateAsync(current.item_id)
        toast.show('Lembrete desligado.')
      } else {
        await enable.mutateAsync(addDays(startOfWeek(today), 6))
        toast.show('Lembrete na agenda, todo domingo.')
      }
    } catch {
      toast.show('Não deu para mudar o lembrete agora. Tente de novo.')
    }
  }

  return (
    <label className="flex min-h-11 w-fit cursor-pointer items-center gap-2.5 text-sm">
      <input
        type="checkbox"
        checked={current !== null}
        disabled={enable.isPending || disable.isPending}
        onChange={() => void toggle()}
        className="size-5 accent-plum"
      />
      Lembrar na agenda todo domingo
    </label>
  )
}
