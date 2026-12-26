import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router'
import { type ISODate, startOfWeek } from '../../lib/dates'
import { ProgressBar } from '../studies/ProgressBar'
import { usePracticeCourses, usePracticeLogs } from './hooks'
import { practiceFrom, progressLabel, weekProgress } from './practice'

/**
 * Progresso da semana dos cursos e idiomas, na visão geral. Some enquanto
 * carrega, se der erro ou se não houver cursos: o resto do dia não depende dele.
 */
export function PracticeWeekCard({ today }: { today: ISODate }) {
  const courses = usePracticeCourses()
  const logs = usePracticeLogs(practiceFrom(today))
  if (!courses.data?.length || !logs.data) return null

  const weekStart = startOfWeek(today)
  const rows = courses.data.map((c) => ({ course: c, p: weekProgress(c, logs.data, weekStart) }))
  const reached = rows.filter((r) => r.p.done >= r.p.total).length

  return (
    <section
      className="rounded-card border border-line bg-surface p-5"
      aria-labelledby="cursos-semana"
    >
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 id="cursos-semana" className="font-display text-[16px] font-semibold">
          Cursos e inglês na semana
        </h2>
        <span className="text-[12.5px] text-muted">
          {reached} de {rows.length} {rows.length === 1 ? 'meta batida' : 'metas batidas'}
        </span>
      </div>
      <ul className="grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
        {rows.map(({ course, p }) => (
          <li key={course.id}>
            <ProgressBar
              size="sm"
              progress={p}
              label={`${course.name}: ${progressLabel(course, p)}`}
            />
          </li>
        ))}
      </ul>
      <Link
        to="/estudos?aba=cursos"
        className="mt-3 inline-flex min-h-11 items-center gap-1 text-sm font-medium text-plum underline-offset-4 hover:underline"
      >
        Registrar prática
        <ChevronRight size={16} strokeWidth={1.8} aria-hidden="true" />
      </Link>
    </section>
  )
}
