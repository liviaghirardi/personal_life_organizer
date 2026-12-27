import type { ISODate } from '../../lib/dates'
import type { Item, Project, ProjectStatus, ProjectTask } from '../../lib/db'
import { shortDate } from '../career/feedbacks'
import type { Progress } from '../studies/contest'

export type TaskWithItem = ProjectTask & { items: Pick<Item, 'date'> | null }
export type ProjectWithTasks = Project & { project_tasks: TaskWithItem[] }

/** Colunas do quadro, na ordem. */
export const STATUSES: { id: ProjectStatus; label: string; column: string; dot: string }[] = [
  { id: 'ideia', label: 'Ideia', column: 'Ideias', dot: 'bg-rose-dust' },
  { id: 'em_andamento', label: 'Em andamento', column: 'Em andamento', dot: 'bg-orchid' },
  { id: 'pausado', label: 'Pausado', column: 'Pausados', dot: 'bg-butter-strong' },
  { id: 'concluido', label: 'Concluído', column: 'Concluídos', dot: 'bg-sage-strong' },
]

export const byPosition = <T extends { position: number; created_at: string }>(list: T[]): T[] =>
  [...list].sort((a, b) => a.position - b.position || a.created_at.localeCompare(b.created_at))

export const columnOf = (projects: ProjectWithTasks[], status: ProjectStatus) =>
  byPosition(projects.filter((p) => p.status === status))

/** 100% só quando não falta nenhuma. */
export function taskProgress(tasks: Pick<ProjectTask, 'done_on'>[]): Progress {
  const done = tasks.filter((t) => t.done_on).length
  const total = tasks.length
  return { done, total, percent: total ? Math.floor((done / total) * 100) : 0 }
}

export const progressLabel = ({ done, total }: Progress) =>
  `${done} de ${total} ${total === 1 ? 'tarefa' : 'tarefas'}`

/** A próxima tarefa: a primeira com data ou, sem nenhuma, a primeira da lista. */
export function nextTask(tasks: TaskWithItem[]): TaskWithItem | undefined {
  const open = byPosition(tasks.filter((t) => !t.done_on))
  const dated = open
    .filter((t) => t.items?.date)
    .sort((a, b) => (a.items?.date ?? '').localeCompare(b.items?.date ?? ''))
  return dated[0] ?? open[0]
}

/** "3 em andamento · 1 concluído este mês." */
export function summary(projects: Project[], today: ISODate): string {
  const active = projects.filter((p) => p.status === 'em_andamento').length
  const done = projects.filter((p) => p.completed_on?.slice(0, 7) === today.slice(0, 7)).length
  return [
    active && `${active} em andamento`,
    done && `${done} ${done === 1 ? 'concluído' : 'concluídos'} este mês`,
  ]
    .filter(Boolean)
    .join(' · ')
}

export function projectDate(p: Project): string {
  if (p.completed_on) return `Concluído em ${shortDate(p.completed_on)}`
  return p.target_date ? `Previsto para ${shortDate(p.target_date)}` : 'Sem data'
}

export const MAX_TAGS = 10
const MAX_TAG_LENGTH = 30

/** "Dev, #design, dev" → ["Dev", "design"]. */
export function parseTags(text: string): string[] {
  const seen = new Set<string>()
  return text
    .split(',')
    .map((t) => t.trim().replace(/^#+\s*/, ''))
    .filter((t) => {
      const key = t.toLocaleLowerCase('pt-BR')
      if (!t || seen.has(key)) return false
      seen.add(key)
      return true
    })
}

export function tagsError(tags: string[]): string | undefined {
  if (tags.length > MAX_TAGS) return `Use até ${MAX_TAGS} marcadores.`
  if (tags.some((t) => t.length > MAX_TAG_LENGTH))
    return `Cada marcador pode ter até ${MAX_TAG_LENGTH} letras.`
}

/** O quadro depois de mover, antes de o banco responder. */
export function moveInBoard(
  projects: ProjectWithTasks[],
  move: { id: string; status: ProjectStatus; before: string | null; today: ISODate },
): ProjectWithTasks[] {
  const moved = projects.find((p) => p.id === move.id)
  if (!moved) return projects
  const column = columnOf(projects, move.status).filter((p) => p.id !== move.id)
  const at = column.findIndex((p) => p.id === move.before)
  column.splice(at < 0 ? column.length : at, 0, {
    ...moved,
    status: move.status,
    completed_on: move.status === 'concluido' ? (moved.completed_on ?? move.today) : null,
  })
  const placed = new Map(column.map((p, position) => [p.id, { ...p, position }]))
  return projects.map((p) => placed.get(p.id) ?? p)
}
