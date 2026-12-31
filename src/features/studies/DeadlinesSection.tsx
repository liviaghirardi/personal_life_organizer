import { CalendarCheck, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { todayISO } from '../../lib/dates'
import type { Course } from '../../lib/db'
import { celebrate } from '../../ui/celebrate'
import { useToast } from '../../ui/useToast'
import type { DeadlineWithItem } from './api'
import { CourseCover } from './CourseBits'
import { DeadlineForm } from './DeadlineForm'
import {
  deadlineWhen,
  forCourse,
  isDone,
  KIND_LABELS,
  remindersLabel,
  type Tone,
  timeLeft,
  titleInCourse,
  upcoming,
} from './deadlines'
import { useDeadlines, useDeleteDeadline, useToggleDeadline } from './hooks'

const card = 'rounded-card border border-line bg-surface'
const UPCOMING_SHOWN = 5

/** Cor da etiqueta, sempre com o texto junto (a cor sozinha não basta). */
const TONE_STYLE: Record<Tone, string> = {
  feito: 'bg-line-soft text-muted',
  atrasado: 'bg-rose-dust/60 text-rose-ink',
  urgente: 'bg-rose-dust/60 text-rose-ink',
  perto: 'bg-butter text-butter-ink',
  longe: 'bg-lavender-mist text-plum',
}

function TimeLeftBadge({ deadline, today }: { deadline: DeadlineWithItem; today: string }) {
  const t = timeLeft(deadline, today)
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${TONE_STYLE[t.tone]}`}
    >
      {t.label}
    </span>
  )
}

/** Caixa de feito: conclui o item da agenda no dia do prazo. */
function DoneBox({ deadline, label }: { deadline: DeadlineWithItem; label: string }) {
  const toggle = useToggleDeadline()
  const toast = useToast()
  const item = deadline.items
  if (!item?.date) return null
  const done = isDone(deadline)
  return (
    <input
      type="checkbox"
      checked={done}
      aria-label={`Feito: ${label}`}
      disabled={toggle.isPending}
      onChange={(e) => {
        if (!done) celebrate(e.target)
        toggle.mutate(
          { itemId: item.id, date: item.date as string, done: !done },
          { onError: () => toast.show('Não deu para salvar agora. Tente de novo.') },
        )
      }}
      className="size-5 shrink-0 accent-plum"
    />
  )
}

/** Na página da disciplina: todos os prazos dela, com lembretes e excluir. */
export function DeadlinesSection({ course }: { course: Pick<Course, 'id' | 'code' | 'name'> }) {
  const deadlines = useDeadlines(course.id)
  const remove = useDeleteDeadline()
  const toast = useToast()
  const [creating, setCreating] = useState(false)
  const [today] = useState(() => todayISO())

  function onDelete(d: DeadlineWithItem, title: string) {
    remove.mutate(d.id, {
      onSuccess: () => toast.show(`${title} saiu da agenda.`),
      onError: () => toast.show('Não deu para excluir agora. Tente de novo.'),
    })
  }

  return (
    <section className={`${card} p-5`} aria-labelledby="prazos-titulo">
      <div className="flex items-center justify-between gap-3">
        <h2 id="prazos-titulo" className="font-display text-lg font-semibold">
          Prazos
        </h2>
        <button
          type="button"
          onClick={() => setCreating(true)}
          className="flex min-h-11 items-center gap-2 rounded-xl border border-line px-3 text-sm font-medium hover:bg-lavender-mist"
        >
          <Plus size={16} strokeWidth={2} aria-hidden="true" />
          Novo prazo
        </button>
      </div>
      <p className="mt-0.5 text-sm text-muted">
        Provas e trabalhos entram na agenda, com lembrete antes.
      </p>

      {deadlines.isError ? (
        <p className="mt-4 text-sm">
          Não deu para carregar os prazos.{' '}
          <button
            type="button"
            onClick={() => void deadlines.refetch()}
            className="min-h-11 font-medium text-plum underline-offset-4 hover:underline"
          >
            Tentar de novo
          </button>
        </p>
      ) : !deadlines.data ? (
        <p className="mt-4 text-sm text-muted" role="status">
          Carregando os prazos…
        </p>
      ) : deadlines.data.length === 0 ? (
        <p className="mt-4 text-sm text-muted">Nenhum prazo por enquanto.</p>
      ) : (
        <ul className="mt-3 flex flex-col divide-y divide-line-soft">
          {forCourse(deadlines.data).map((d) => {
            const item = d.items
            const title = titleInCourse(item?.title ?? '', course)
            return (
              <li key={d.id} className="flex items-center gap-3 py-2.5">
                <DoneBox deadline={d} label={title} />
                <div className="min-w-0 flex-1">
                  <p className={`font-medium ${isDone(d) ? 'text-muted line-through' : ''}`}>
                    {title}
                  </p>
                  <p className="text-xs text-muted">
                    {KIND_LABELS[d.kind]} ·{' '}
                    {deadlineWhen(item?.date ?? null, item?.start_time ?? null, today)} ·{' '}
                    {remindersLabel([
                      item?.reminder_minutes ?? null,
                      ...(item?.extra_reminder_minutes ?? []),
                    ])}
                  </p>
                </div>
                <TimeLeftBadge deadline={d} today={today} />
                <button
                  type="button"
                  onClick={() => onDelete(d, title)}
                  disabled={remove.isPending}
                  aria-label={`Excluir ${title}`}
                  className="flex size-11 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-porcelain hover:text-plum"
                >
                  <Trash2 size={16} strokeWidth={1.6} aria-hidden="true" />
                </button>
              </li>
            )
          })}
        </ul>
      )}

      {creating && <DeadlineForm courseId={course.id} onClose={() => setCreating(false)} />}
    </section>
  )
}

/** Na aba Faculdade: os próximos prazos de todas as disciplinas. */
export function UpcomingDeadlines() {
  const deadlines = useDeadlines()
  const [today] = useState(() => todayISO())
  if (!deadlines.data) return null
  const next = upcoming(deadlines.data)
  const shown = next.slice(0, UPCOMING_SHOWN)

  return (
    <section className={`${card} p-5`} aria-labelledby="proximos-prazos">
      <h2 id="proximos-prazos" className="font-display text-lg font-semibold">
        Próximos prazos
      </h2>
      {shown.length === 0 ? (
        <p className="mt-2 flex items-center gap-2 text-sm text-muted">
          <CalendarCheck size={16} strokeWidth={1.6} aria-hidden="true" />
          Nenhum prazo pela frente. Cadastre provas e trabalhos na página de cada disciplina.
        </p>
      ) : (
        <ul className="mt-2 flex flex-col divide-y divide-line-soft">
          {shown.map((d) => {
            const course = d.courses
            const title = course ? titleInCourse(d.items?.title ?? '', course) : d.items?.title
            return (
              <li key={d.id}>
                <Link
                  to={course ? `/estudos/disciplinas/${course.id}` : '/estudos'}
                  className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-2.5 hover:bg-porcelain"
                >
                  {course && <CourseCover course={course} />}
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{title}</p>
                    <p className="truncate text-xs text-muted">
                      {[
                        course?.name,
                        deadlineWhen(d.items?.date ?? null, d.items?.start_time ?? null, today),
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  </div>
                  <TimeLeftBadge deadline={d} today={today} />
                </Link>
              </li>
            )
          })}
        </ul>
      )}
      {next.length > UPCOMING_SHOWN && (
        <p className="mt-2 text-xs text-muted">E mais {next.length - UPCOMING_SHOWN} na agenda.</p>
      )}
    </section>
  )
}
