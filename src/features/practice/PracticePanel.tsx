import { Languages, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { type ISODate, startOfWeek, todayISO } from '../../lib/dates'
import type { PracticeCourse, PracticeLog } from '../../lib/db'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { EmptyState } from '../../ui/EmptyState'
import { ProgressBar } from '../../ui/ProgressBar'
import { useToast } from '../../ui/useToast'
import { useDeletePracticeLog, usePracticeCourses, usePracticeLogs } from './hooks'
import { PracticeCourseForm } from './PracticeCourseForm'
import { PracticeLogForm } from './PracticeLogForm'
import {
  dayLabel,
  goalLabel,
  KIND_LABELS,
  logSummary,
  practicedDays,
  practiceFrom,
  progressLabel,
  remainingLabel,
  weekProgress,
} from './practice'

const WEEK_LETTERS = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D']
const WEEK_NAMES = ['segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado', 'domingo']
const RECENT_LIMIT = 8

type Dialog =
  | { kind: 'new-course' }
  | { kind: 'edit-course'; course: PracticeCourse }
  | { kind: 'log'; courseId?: string }

/** Aba "Cursos e inglês": metas da semana, registro rápido e últimas práticas. */
export function PracticePanel() {
  const [today] = useState(() => todayISO())
  const courses = usePracticeCourses()
  const logs = usePracticeLogs(practiceFrom(today))
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const close = () => setDialog(null)

  const newButton = (
    <Button onClick={() => setDialog({ kind: 'new-course' })} variant="secondary">
      <Plus size={16} strokeWidth={2} aria-hidden="true" />
      Novo curso
    </Button>
  )

  let body
  if (courses.isError || logs.isError) {
    body = (
      <Card>
        <p>Não deu para carregar seus cursos agora.</p>
        <button
          type="button"
          onClick={() => {
            void courses.refetch()
            void logs.refetch()
          }}
          className="mt-3 min-h-11 font-medium text-plum underline-offset-4 hover:underline"
        >
          Tentar de novo
        </button>
      </Card>
    )
  } else if (!courses.data || !logs.data) {
    body = (
      <p className="text-muted" role="status">
        Carregando seus cursos…
      </p>
    )
  } else if (courses.data.length === 0) {
    body = (
      <EmptyState
        icon={Languages}
        title="Nenhum curso ou idioma por aqui ainda."
        action={newButton}
      >
        Cadastre o curso, escolha uma meta por semana (em tempo ou lições) e registre cada prática
        em segundos.
      </EmptyState>
    )
  } else {
    const list = courses.data
    const all = logs.data
    body = (
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap justify-end gap-2">
          {newButton}
          <Button onClick={() => setDialog({ kind: 'log' })}>
            <Plus size={16} strokeWidth={2} aria-hidden="true" />
            Registrar prática
          </Button>
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_20rem]">
          <ul className="grid content-start gap-4 md:grid-cols-2" aria-label="Cursos e idiomas">
            {list.map((c) => (
              <li key={c.id}>
                <CourseCard
                  course={c}
                  logs={all}
                  today={today}
                  onEdit={() => setDialog({ kind: 'edit-course', course: c })}
                  onLog={() => setDialog({ kind: 'log', courseId: c.id })}
                />
              </li>
            ))}
          </ul>
          <RecentLogs courses={list} logs={all} today={today} />
        </div>
      </div>
    )
  }

  return (
    <>
      {body}
      {dialog?.kind === 'new-course' && (
        <PracticeCourseForm position={courses.data?.length ?? 0} onClose={close} />
      )}
      {dialog?.kind === 'edit-course' && (
        <PracticeCourseForm course={dialog.course} onClose={close} />
      )}
      {dialog?.kind === 'log' && courses.data && (
        <PracticeLogForm
          courses={courses.data}
          courseId={dialog.courseId}
          logs={logs.data ?? []}
          today={today}
          onClose={close}
        />
      )}
    </>
  )
}

function CourseCard({
  course,
  logs,
  today,
  onEdit,
  onLog,
}: {
  course: PracticeCourse
  logs: PracticeLog[]
  today: ISODate
  onEdit: () => void
  onLog: () => void
}) {
  const weekStart = startOfWeek(today)
  const p = weekProgress(course, logs, weekStart)
  const days = practicedDays(course.id, logs, weekStart)
  const details = [KIND_LABELS[course.kind], course.platform].filter(Boolean).join(' · ')
  const done = p.done >= p.total

  return (
    <Card
      as="article"
      className="flex h-full flex-col gap-4"
      aria-labelledby={`pratica-${course.id}`}
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="mt-1 size-3 shrink-0 rounded-full border border-line"
          style={{ backgroundColor: course.color }}
        />
        <div className="min-w-0 flex-1">
          <h2
            id={`pratica-${course.id}`}
            className="font-display text-lg leading-snug font-semibold"
          >
            {course.name}
          </h2>
          <p className="mt-0.5 text-sm text-muted">{details}</p>
        </div>
        <button
          type="button"
          onClick={onEdit}
          aria-label={`Editar ${course.name}`}
          className="-mt-1 -mr-2 flex size-11 items-center justify-center rounded-xl text-muted hover:bg-porcelain hover:text-plum"
        >
          <Pencil size={16} strokeWidth={1.6} aria-hidden="true" />
        </button>
      </div>

      <div>
        <ProgressBar progress={p} label={progressLabel(course, p)} />
        <p className={`mt-1.5 text-[13px] ${done ? 'font-medium text-plum' : 'text-muted'}`}>
          {remainingLabel(course, p, today)}
        </p>
        <p className="text-[12.5px] text-muted">{goalLabel(course)}</p>
      </div>

      <ul className="grid grid-cols-7 gap-1.5" aria-label="Dias com prática nesta semana">
        {days.map((on, i) => (
          <li
            key={i}
            className={`flex h-8 items-center justify-center rounded-lg text-[12px] ${
              on ? 'bg-orchid font-semibold text-on-accent' : 'bg-line-soft text-muted'
            }`}
          >
            <span aria-hidden="true">{WEEK_LETTERS[i]}</span>
            <span className="sr-only">
              {WEEK_NAMES[i]}: {on ? 'praticou' : 'sem prática'}
            </span>
          </li>
        ))}
      </ul>

      <button
        type="button"
        onClick={onLog}
        aria-label={`Registrar prática de ${course.name}`}
        className="mt-auto flex min-h-11 items-center justify-center gap-2 rounded-xl border border-line text-sm font-medium hover:border-soft-lilac hover:text-plum"
      >
        <Plus size={16} strokeWidth={2} aria-hidden="true" />
        Registrar prática
      </button>
    </Card>
  )
}

function RecentLogs({
  courses,
  logs,
  today,
}: {
  courses: PracticeCourse[]
  logs: PracticeLog[]
  today: ISODate
}) {
  const remove = useDeletePracticeLog()
  const toast = useToast()
  const names = new Map(courses.map((c) => [c.id, c.name]))
  const recent = logs.slice(0, RECENT_LIMIT)

  async function onDelete(log: PracticeLog) {
    try {
      await remove.mutateAsync(log.id)
      toast.show('Registro excluído.')
    } catch {
      toast.show('Não deu para excluir agora. Tente de novo.')
    }
  }

  return (
    <Card as="section" className="self-start" aria-labelledby="ultimas-praticas">
      <h2 id="ultimas-praticas" className="font-display text-[16px] font-semibold">
        Últimas práticas
      </h2>
      {recent.length === 0 ? (
        <p className="mt-2 text-sm text-muted">
          Nada registrado nas últimas semanas. Que tal começar hoje?
        </p>
      ) : (
        <ul className="mt-2">
          {recent.map((l) => {
            const name = names.get(l.course_id) ?? 'Curso'
            const day = dayLabel(l.practiced_on, today)
            return (
              <li
                key={l.id}
                className="flex items-start gap-2 border-b border-line-soft py-2.5 last:border-b-0"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm">
                    <span className="font-medium">{name}</span>
                    <span className="text-muted"> · {logSummary(l)}</span>
                  </p>
                  {l.note && <p className="truncate text-[13px] text-muted">{l.note}</p>}
                  <p className="text-[12px] text-muted first-letter:uppercase">{day}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void onDelete(l)}
                  aria-label={`Excluir registro de ${name}, ${day}`}
                  className="flex size-11 shrink-0 items-center justify-center rounded-xl text-muted hover:bg-rose-dust/15 hover:text-plum"
                >
                  <Trash2 size={15} strokeWidth={1.6} aria-hidden="true" />
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}
