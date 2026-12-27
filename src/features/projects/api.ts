import type { ISODate } from '../../lib/dates'
import type { NewProject, ProjectChanges, ProjectStatus } from '../../lib/db'
import { supabase } from '../../lib/supabase'
import type { ProjectWithTasks } from './projects'

/** Projetos com as tarefas e o dia de cada uma na agenda. */
export async function fetchProjects(): Promise<ProjectWithTasks[]> {
  const { data, error } = await supabase
    .from('projects')
    .select('*, project_tasks(*, items(date))')
    .order('position')
  if (error) throw error
  return data
}

export async function createProject(values: NewProject): Promise<void> {
  const { error } = await supabase.from('projects').insert(values)
  if (error) throw error
}

export async function updateProject(id: string, changes: ProjectChanges): Promise<void> {
  const { error } = await supabase.from('projects').update(changes).eq('id', id)
  if (error) throw error
}

/** Exclui o projeto; o banco tira as tarefas dele da agenda. */
export async function deleteProject(id: string): Promise<void> {
  const { error } = await supabase.from('projects').delete().eq('id', id)
  if (error) throw error
}

export type ProjectMove = {
  id: string
  status: ProjectStatus
  /** O projeto que fica logo depois; null = fim da coluna. */
  before: string | null
  today: ISODate
}

export async function moveProject({ id, status, before, today }: ProjectMove): Promise<void> {
  const { error } = await supabase.rpc('move_project', {
    p_id: id,
    p_status: status,
    p_today: today,
    ...(before ? { p_before: before } : {}),
  })
  if (error) throw error
}

export type TaskInput = { title: string; date: ISODate | null }

/** Cria a tarefa e, quando tem data, o item da agenda. */
export async function createTask(projectId: string, { title, date }: TaskInput): Promise<void> {
  const { error } = await supabase.rpc('create_project_task', {
    p_project_id: projectId,
    p_title: title,
    ...(date ? { p_date: date } : {}),
  })
  if (error) throw error
}

/** Muda a tarefa e o item da agenda; sem data, ela sai da agenda. */
export async function updateTask(id: string, { title, date }: TaskInput): Promise<void> {
  const { error } = await supabase.rpc('update_project_task', {
    p_id: id,
    p_title: title,
    ...(date ? { p_date: date } : {}),
  })
  if (error) throw error
}

/** Conclui (com o dia) ou reabre (null); o banco faz o mesmo na agenda. */
export async function setTaskDone(id: string, doneOn: ISODate | null): Promise<void> {
  const { error } = await supabase.from('project_tasks').update({ done_on: doneOn }).eq('id', id)
  if (error) throw error
}

export async function deleteTask(id: string): Promise<void> {
  const { error } = await supabase.from('project_tasks').delete().eq('id', id)
  if (error) throw error
}
