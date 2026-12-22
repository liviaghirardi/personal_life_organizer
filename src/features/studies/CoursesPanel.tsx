import { GraduationCap, Plus } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import type { CourseWithGrades } from './api'
import { nextPosition } from './contest'
import { BelowAlert, CourseCover, SituationBadge } from './CourseBits'
import { CourseForm } from './CourseForm'
import { UpcomingDeadlines } from './DeadlinesSection'
import { courseAverage, formatScore, isBelow, situation, STATUS_LABELS } from './courses'
import { useCourses } from './hooks'

const card = 'rounded-card border border-line bg-white'

/** Aba Faculdade: disciplinas com a média e a situação de cada uma. */
export function CoursesPanel() {
  const courses = useCourses()
  const [creating, setCreating] = useState(false)

  const newButton = (
    <button
      type="button"
      onClick={() => setCreating(true)}
      className="flex min-h-11 items-center gap-2 rounded-xl bg-plum px-4 text-sm font-semibold text-white hover:bg-deep-aubergine"
    >
      <Plus size={16} strokeWidth={2} aria-hidden="true" />
      Nova disciplina
    </button>
  )

  return (
    <>
      {courses.isError ? (
        <div className={`${card} p-5`}>
          <p>Não deu para carregar suas disciplinas agora.</p>
          <button
            type="button"
            onClick={() => void courses.refetch()}
            className="mt-3 min-h-11 font-medium text-plum underline-offset-4 hover:underline"
          >
            Tentar de novo
          </button>
        </div>
      ) : !courses.data ? (
        <p className="text-muted" role="status">
          Carregando suas disciplinas…
        </p>
      ) : courses.data.length === 0 ? (
        <div className={`${card} flex flex-col items-center p-8 text-center`}>
          <GraduationCap size={32} strokeWidth={1.4} aria-hidden="true" className="text-orchid" />
          <p className="mt-3 font-medium">Nenhuma disciplina por aqui ainda.</p>
          <p className="mt-1 mb-4 max-w-sm text-sm text-muted">
            Cadastre as disciplinas do semestre e lance as notas: a média e a situação aparecem
            sozinhas.
          </p>
          {newButton}
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <UpcomingDeadlines />
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-lg font-semibold">Médias do semestre</h2>
            {newButton}
          </div>
          <ul className="grid gap-4 md:grid-cols-2">
            {courses.data.map((c) => (
              <li key={c.id}>
                <CourseCard course={c} />
              </li>
            ))}
          </ul>
        </div>
      )}
      {creating && (
        <CourseForm
          position={nextPosition(courses.data ?? [])}
          onClose={() => setCreating(false)}
        />
      )}
    </>
  )
}

function CourseCard({ course }: { course: CourseWithGrades }) {
  const passing = Number(course.passing_grade)
  const { average, final } = courseAverage(course.grades)
  const s = situation(course.grades, passing)
  const details = [course.teacher, course.schedule].filter(Boolean).join(' · ')
  return (
    <Link
      to={`/estudos/disciplinas/${course.id}`}
      className={`${card} flex h-full flex-col gap-3 p-5 hover:border-soft-lilac`}
    >
      <div className="flex items-start gap-3">
        <CourseCover course={course} />
        <div className="min-w-0 flex-1">
          <h3 className="font-display text-lg leading-snug font-semibold">{course.name}</h3>
          {details && <p className="mt-0.5 truncate text-sm text-muted">{details}</p>}
          {course.status !== 'cursando' && (
            <p className="mt-0.5 text-xs text-muted">{STATUS_LABELS[course.status]}</p>
          )}
        </div>
      </div>
      <div className="mt-auto flex items-end justify-between gap-3">
        <p className="text-plum">
          <span className="font-display text-3xl font-semibold tabular-nums">
            {average === null ? '—' : formatScore(average)}
          </span>{' '}
          <span className="text-sm">{final ? 'média final' : 'média até agora'}</span>
        </p>
        <SituationBadge situation={s} />
      </div>
      {isBelow(s) && <BelowAlert>{`Média abaixo de ${formatScore(passing)}`}</BelowAlert>}
    </Link>
  )
}
