/**
 * Cursos da carreira: ordem, validação do formulário e exportação para o currículo.
 */
import type { ISODate } from '../../lib/dates'
import type { CareerCourse } from '../../lib/db'
import { fileKind, fileProblem, safeFileName } from '../studies/materials'
import { monthTitle } from './feedbacks'

export type CourseValues = Pick<
  CareerCourse,
  'name' | 'institution' | 'hours' | 'progress' | 'completed_on'
>

export const isDone = (c: Pick<CareerCourse, 'progress'>) => c.progress === 100

/** Em andamento primeiro (os mais adiantados antes); depois os concluídos, do mais novo ao mais antigo. */
export function sortCourses(list: CareerCourse[]): CareerCourse[] {
  return [...list].sort(
    (a, b) =>
      Number(isDone(a)) - Number(isDone(b)) ||
      b.progress - a.progress ||
      (b.completed_on ?? '').localeCompare(a.completed_on ?? '') ||
      a.name.localeCompare(b.name, 'pt-BR'),
  )
}

// ------------------------------------------------------------------ certificado

/** Caminho no bucket `materials`: "<user_id>/certificados/<id>-<nome>". */
export function certificatePath(userId: string, name: string, id: string): string {
  return `${userId}/certificados/${id}-${safeFileName(name)}`
}

/** Motivo para recusar o arquivo; null se estiver tudo certo. */
export function certificateProblem(file: File): string | null {
  const kind = fileKind({ mime_type: file.type, storage_path: file.name })
  if (kind !== 'pdf' && kind !== 'imagem') return 'Envie o certificado em PDF ou imagem.'
  return fileProblem(file)
}

// ------------------------------------------------------------------ formulário

export type CourseDraft = {
  name: string
  institution: string
  hours: string
  progress: string
  completed_on: string
}
export type CourseErrors = Partial<Record<keyof CourseDraft, string>>

function intBetween(text: string, min: number, max: number): number | null {
  const v = text.trim()
  if (!/^\d{1,5}$/.test(v)) return null
  const n = Number(v)
  return n >= min && n <= max ? n : null
}

/** Confere o formulário: devolve os valores prontos ou os erros de cada campo. */
export function readCourseDraft(
  d: CourseDraft,
  today: ISODate,
): { values: CourseValues; errors: null } | { values: null; errors: CourseErrors } {
  const errors: CourseErrors = {}
  const hours = d.hours.trim() ? intBetween(d.hours, 1, 10000) : null
  const progress = intBetween(d.progress, 0, 100)
  if (!d.name.trim()) errors.name = 'Dê um nome ao curso.'
  if (d.hours.trim() && hours === null) errors.hours = 'Informe as horas, de 1 a 10000.'
  if (progress === null) errors.progress = 'Informe de 0 a 100.'
  // A data é opcional, e só vale para curso concluído.
  const completed = progress === 100 && d.completed_on ? d.completed_on : null
  if (completed && completed > today) errors.completed_on = 'Use hoje ou um dia que já passou.'
  if (progress === null || Object.keys(errors).length > 0) return { values: null, errors }
  return {
    values: {
      name: d.name.trim(),
      institution: d.institution.trim() || null,
      hours,
      progress,
      completed_on: completed,
    },
    errors: null,
  }
}

// ------------------------------------------------------------------ exportação

export type ExportFormat = 'texto' | 'markdown'
export const EXPORT_TITLE = 'Cursos e certificados'

/** Para o nome do curso não virar formatação no Markdown. */
function escapeMarkdown(text: string): string {
  return text.replace(/[\\`*_[\]<>#|~]/g, '\\$&')
}

/** Uma linha por curso: nome, instituição, carga horária e quando terminou. */
export function exportCourses(
  list: CareerCourse[],
  format: ExportFormat,
  includeOngoing: boolean,
): string {
  const sorted = sortCourses(list)
  const chosen = [
    ...sorted.filter(isDone),
    ...(includeOngoing ? sorted.filter((c) => !isDone(c)) : []),
  ]
  if (chosen.length === 0) return ''
  const md = format === 'markdown'
  const text = (value: string) => (md ? escapeMarkdown(value) : value)
  const lines = chosen.map((c) => {
    const when = isDone(c) ? c.completed_on && monthTitle(c.completed_on) : 'em andamento'
    const details = [c.institution && text(c.institution), c.hours && `${c.hours} h`, when]
    const name = md ? `**${text(c.name)}**` : c.name
    return `${md ? '-' : '•'} ${[name, ...details].filter(Boolean).join(' · ')}`
  })
  return `${md ? '## ' : ''}${EXPORT_TITLE}\n\n${lines.join('\n')}\n`
}
