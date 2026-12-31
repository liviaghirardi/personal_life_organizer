import { ArrowLeft, CalendarClock, ChevronLeft, ChevronRight } from 'lucide-react'
import { useId, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { addDays, type ISODate, startOfWeek, todayISO, weekdayIndex } from '../../lib/dates'
import { celebrate } from '../../ui/celebrate'
import { useToast } from '../../ui/useToast'
import { dayLabel, weekFromParam, weekTitle } from '../agenda/week'
import { ChangeDayDialog } from './ChangeDayDialog'
import { countdown } from './contest'
import { field } from './Field'
import { useContestDetails, useContests, useSetTopicStudied, useToggleReview } from './hooks'
import { ProgressBar } from './ProgressBar'
import { dayText, durationText } from './schedule'
import { type ScheduleRow, scheduleRows, scheduleWeek } from './scheduleRows'

const card = 'rounded-card border border-line bg-surface'
const navButton =
  'flex size-11 items-center justify-center rounded-xl border border-line bg-surface hover:bg-lavender-mist'
const UNDATED = 20

/** O cronograma de todos os concursos, uma semana por vez. */
export function SchedulePage() {
  const id = useId()
  const [today] = useState(() => todayISO())
  const [params, setParams] = useSearchParams()
  const [subject, setSubject] = useState('')
  const [changing, setChanging] = useState<ScheduleRow | null>(null)
  const [allUndated, setAllUndated] = useState(false)
  const contests = useContests()
  const list = contests.data ?? []
  const details = useContestDetails(list.map((c) => c.id))

  const loading = contests.isPending || details.some((d) => d.isPending)
  const failed = contests.isError || details.some((d) => d.isError)
  const asked = list.find((c) => c.id === params.get('concurso'))
  const monday = weekFromParam(params.get('semana'), today)
  const thisWeek = monday === startOfWeek(today)

  const shown = details.flatMap((d) =>
    d.data && (!asked || d.data.id === asked.id) ? [d.data] : [],
  )
  const rows = shown
    .flatMap((c) => scheduleRows(c, today))
    .sort((a, b) => (a.date ?? '9999').localeCompare(b.date ?? '9999'))
  const subjects = [...new Set(shown.flatMap((c) => c.contest_subjects.map((s) => s.name)))].sort(
    (a, b) => a.localeCompare(b, 'pt-BR'),
  )
  // A matéria escolhida pode não existir no outro concurso.
  const onlySubject = subjects.includes(subject) ? subject : ''
  const week = scheduleWeek(
    onlySubject ? rows.filter((r) => r.subject === onlySubject) : rows,
    monday,
  )

  function go(changes: Record<string, string | null>) {
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    setParams(next, { replace: true })
  }
  const goToWeek = (date: ISODate) =>
    go({ semana: startOfWeek(date) === startOfWeek(today) ? null : startOfWeek(date) })

  const row = (r: ScheduleRow, showDate = false) => (
    <Row
      key={r.id}
      row={r}
      today={today}
      showContest={shown.length > 1}
      showDate={showDate}
      onChangeDay={() => setChanging(r)}
    />
  )

  return (
    <section aria-labelledby={`${id}-title`} className="flex flex-col gap-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link
            to={asked ? `/estudos/concursos/${asked.id}` : '/estudos?aba=concursos'}
            className="inline-flex min-h-11 items-center gap-1.5 text-sm text-muted hover:text-plum"
          >
            <ArrowLeft size={16} strokeWidth={1.8} aria-hidden="true" />
            {asked ? asked.name : 'Concursos'}
          </Link>
          <h1
            id={`${id}-title`}
            className="font-display text-2xl leading-tight font-semibold md:text-3xl"
          >
            Cronograma
          </h1>
        </div>
        <nav aria-label="Semanas" className="flex gap-1">
          <button
            type="button"
            aria-label="Semana anterior"
            onClick={() => goToWeek(addDays(monday, -7))}
            className={navButton}
          >
            <ChevronLeft size={16} strokeWidth={1.8} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => goToWeek(today)}
            aria-current={thisWeek ? 'date' : undefined}
            className="min-h-11 rounded-xl border border-line bg-surface px-3.5 text-sm font-medium hover:bg-lavender-mist"
          >
            Esta semana
          </button>
          <button
            type="button"
            aria-label="Próxima semana"
            onClick={() => goToWeek(addDays(monday, 7))}
            className={navButton}
          >
            <ChevronRight size={16} strokeWidth={1.8} aria-hidden="true" />
          </button>
        </nav>
      </header>

      {failed ? (
        <div className={`${card} p-5`}>
          <p>Não deu para carregar seu cronograma agora.</p>
          <button
            type="button"
            onClick={() => {
              if (contests.isError) void contests.refetch()
              for (const d of details) if (d.isError) void d.refetch()
            }}
            className="mt-3 min-h-11 font-medium text-plum underline-offset-4 hover:underline"
          >
            Tentar de novo
          </button>
        </div>
      ) : loading ? (
        <p className="text-muted" role="status">
          Carregando seu cronograma…
        </p>
      ) : rows.length === 0 ? (
        <div className={`${card} flex flex-col items-center p-8 text-center`}>
          <CalendarClock size={32} strokeWidth={1.4} aria-hidden="true" className="text-orchid" />
          <p className="mt-3 font-medium">Nada para mostrar ainda.</p>
          <p className="mt-1 max-w-sm text-sm text-muted">
            Cadastre as matérias e os tópicos do edital, e eles aparecem aqui.
          </p>
          <Link
            to={asked ? `/estudos/concursos/${asked.id}` : '/estudos?aba=concursos'}
            className="mt-3 inline-flex min-h-11 items-center rounded-xl bg-plum px-4 text-sm font-medium text-on-accent hover:bg-deep-aubergine"
          >
            Ir para {asked ? asked.name : 'os concursos'}
          </Link>
        </div>
      ) : (
        <>
          <div className={`${card} flex flex-col gap-4 p-5`}>
            <div>
              <h2 aria-live="polite" className="font-display text-lg font-semibold">
                {weekTitle(monday, Number(today.slice(0, 4)))}
              </h2>
              <p className="text-sm text-muted">
                {week.total === 0
                  ? 'Semana livre no cronograma.'
                  : week.minutes > 0
                    ? `Previsto: ${durationText(week.minutes)} de estudo`
                    : 'Só revisões'}
                {asked?.exam_date && examText(asked.exam_date, today)}
              </p>
            </div>
            {week.total > 0 && (
              <ProgressBar
                label={`${week.done} de ${week.total} feitos nesta semana`}
                progress={{
                  done: week.done,
                  total: week.total,
                  percent: Math.round((week.done / week.total) * 100),
                }}
              />
            )}
            {(list.length > 1 || subjects.length > 1) && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {list.length > 1 && (
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor={`${id}-contest`} className="text-sm text-muted">
                      Concurso
                    </label>
                    <select
                      id={`${id}-contest`}
                      value={asked?.id ?? ''}
                      onChange={(e) => go({ concurso: e.target.value || null })}
                      className={field}
                    >
                      <option value="">Todos</option>
                      {list.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                {subjects.length > 1 && (
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor={`${id}-subject`} className="text-sm text-muted">
                      Matéria
                    </label>
                    <select
                      id={`${id}-subject`}
                      value={onlySubject}
                      onChange={(e) => setSubject(e.target.value)}
                      className={field}
                    >
                      <option value="">Todas</option>
                      {subjects.map((s) => (
                        <option key={s}>{s}</option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            )}
          </div>

          {thisWeek && week.late.length > 0 && (
            <section aria-labelledby={`${id}-late`} className={`${card} p-5`}>
              <h2 id={`${id}-late`} className="font-display text-base font-semibold">
                Ficou para trás ({week.late.length})
              </h2>
              <p className="text-sm text-muted">
                Escolha um novo dia, ou use “Reajustar cronograma” na página do concurso para mover
                tudo de uma vez.
              </p>
              <ul className="mt-1">{week.late.map((r) => row(r, true))}</ul>
            </section>
          )}

          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
            {week.days.map((d) => {
              const isToday = d.date === today
              const headingId = `${id}-${d.date}`
              return (
                <section
                  key={d.date}
                  aria-labelledby={headingId}
                  className={`${card} px-5 py-4 ${isToday ? 'border-soft-lilac' : ''}`}
                >
                  <div className="flex items-baseline justify-between gap-3">
                    <h2
                      id={headingId}
                      className="font-display text-base font-semibold first-letter:uppercase"
                    >
                      {dayLabel(d.date, weekdayIndex(d.date))}
                      {isToday && <span className="text-plum"> · hoje</span>}
                    </h2>
                    <p className="shrink-0 text-sm text-muted">
                      {d.rows.length === 0 ? 'Livre' : d.minutes > 0 && durationText(d.minutes)}
                    </p>
                  </div>
                  {d.rows.length > 0 && <ul className="mt-1">{d.rows.map((r) => row(r))}</ul>}
                </section>
              )
            })}
          </div>

          {week.undated.length > 0 && (
            <details className={`${card} px-5 py-3`}>
              <summary className="min-h-11 cursor-pointer py-2.5 font-display text-base font-semibold">
                Sem dia marcado ({week.undated.length})
              </summary>
              <ul>
                {(allUndated ? week.undated : week.undated.slice(0, UNDATED)).map((r) => row(r))}
              </ul>
              {week.undated.length > UNDATED && !allUndated && (
                <button
                  type="button"
                  onClick={() => setAllUndated(true)}
                  className="min-h-11 rounded-xl px-2 text-sm text-plum hover:bg-porcelain"
                >
                  Ver todos
                </button>
              )}
            </details>
          )}
        </>
      )}

      {changing && (
        <ChangeDayDialog row={changing} today={today} onClose={() => setChanging(null)} />
      )}
    </section>
  )
}

function examText(examDate: ISODate, today: ISODate) {
  const left = countdown(examDate, today)
  return left.kind === 'none'
    ? ''
    : ` · ${left.text}${left.kind === 'future' ? ' para a prova' : ''}`
}

function Row({
  row: r,
  today,
  showContest,
  showDate,
  onChangeDay,
}: {
  row: ScheduleRow
  today: ISODate
  showContest: boolean
  showDate: boolean
  onChangeDay: () => void
}) {
  const id = useId()
  const studied = useSetTopicStudied()
  const review = useToggleReview()
  const toast = useToast()
  // A caixa responde na hora; depois de salvar, vale o que está guardado.
  const [chosen, setChosen] = useState<boolean | null>(null)
  const done = chosen ?? r.status === 'Feito'

  function onToggle(box: HTMLInputElement) {
    const { checked } = box
    // Toque duplo na revisão: espera a primeira resposta.
    if (r.reviewItemId && chosen !== null) return
    if (checked) celebrate(box)
    setChosen(checked)
    const onSettled = () => setChosen(null)
    const onError = () => toast.show('Não deu para salvar agora. Tente de novo.')
    if (r.reviewItemId) {
      review.mutate(
        { itemId: r.reviewItemId, date: r.date!, done: checked },
        { onError, onSettled },
      )
      return
    }
    studied.mutate(
      { contestId: r.contestId, id: r.topicId, studiedOn: checked ? today : null },
      {
        onSuccess: () =>
          toast.show(
            checked
              ? 'Estudado hoje! As revisões de 1, 7 e 30 dias já estão no cronograma.'
              : 'Desmarcado. As revisões pendentes saíram do cronograma.',
          ),
        onError,
        onSettled,
      },
    )
  }

  return (
    <li className="flex min-h-12 items-center gap-3 border-b border-line-soft last:border-b-0">
      <input
        id={id}
        type="checkbox"
        checked={done}
        onChange={(e) => onToggle(e.target)}
        className="size-5 shrink-0 accent-orchid"
      />
      <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer py-2 text-sm break-words">
        <span className={done ? 'text-muted line-through' : ''}>{r.topic}</span>{' '}
        <span className="block text-xs text-muted">
          {[
            r.subject,
            r.kind,
            showDate && r.date ? dayText(r.date) : null,
            showContest ? r.contest : null,
          ]
            .filter(Boolean)
            .join(' · ')}
        </span>
        {!done && r.status === 'Ficou para trás' && !showDate && (
          <span className="mt-1 inline-block rounded-full bg-butter px-2.5 py-0.5 text-xs font-medium text-deep-aubergine">
            Ficou para trás
          </span>
        )}
      </label>
      {!done && (
        <button
          type="button"
          onClick={onChangeDay}
          aria-label={`${r.date ? 'Mudar o dia' : 'Marcar um dia'}: ${r.topic}, ${r.kind}`}
          className="flex size-11 shrink-0 items-center justify-center rounded-xl text-muted hover:bg-porcelain"
        >
          <CalendarClock size={16} strokeWidth={1.6} aria-hidden="true" />
        </button>
      )}
    </li>
  )
}
