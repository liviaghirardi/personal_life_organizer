import { type QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { ISODate } from '../../lib/dates'
import type { NewProject, ProjectChanges } from '../../lib/db'
import { itemKeys } from '../items/hooks'
import * as api from './api'
import { moveInBoard, type ProjectWithTasks } from './projects'

/** Dentro de "items": mudar um item na agenda já atualiza os projetos. */
export const projectsKey = itemKeys.projects

export function useProjects() {
  return useQuery({ queryKey: projectsKey, queryFn: api.fetchProjects })
}

/** Tarefas com data são itens da agenda: atualiza os dois lados. */
const refresh = (qc: QueryClient) =>
  Promise.all([
    qc.invalidateQueries({ queryKey: itemKeys.all }),
    qc.invalidateQueries({ queryKey: itemKeys.completionsAll }),
  ])

function useProjectMutation<V>(
  fn: (vars: V) => Promise<void>,
  patch?: (projects: ProjectWithTasks[], vars: V) => ProjectWithTasks[],
) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onMutate: async (vars: V) => {
      if (!patch) return undefined
      await qc.cancelQueries({ queryKey: projectsKey })
      const previous = qc.getQueryData<ProjectWithTasks[]>(projectsKey)
      if (previous) qc.setQueryData(projectsKey, patch(previous, vars))
      return previous
    },
    onError: (_err, _vars, previous) => {
      if (previous) qc.setQueryData(projectsKey, previous)
    },
    onSettled: () => refresh(qc),
  })
}

export const useCreateProject = () =>
  useProjectMutation((values: NewProject) => api.createProject(values))

export const useUpdateProject = () =>
  useProjectMutation(({ id, changes }: { id: string; changes: ProjectChanges }) =>
    api.updateProject(id, changes),
  )

export const useDeleteProject = () => useProjectMutation((id: string) => api.deleteProject(id))

export const useMoveProject = () =>
  useProjectMutation((move: api.ProjectMove) => api.moveProject(move), moveInBoard)

export const useCreateTask = () =>
  useProjectMutation(({ projectId, ...task }: api.TaskInput & { projectId: string }) =>
    api.createTask(projectId, task),
  )

export const useUpdateTask = () =>
  useProjectMutation(({ id, ...task }: api.TaskInput & { id: string }) => api.updateTask(id, task))

export const useDeleteTask = () => useProjectMutation((id: string) => api.deleteTask(id))

export const useToggleTask = () =>
  useProjectMutation(
    ({ id, doneOn }: { id: string; doneOn: ISODate | null }) => api.setTaskDone(id, doneOn),
    (projects, { id, doneOn }) =>
      projects.map((p) => ({
        ...p,
        project_tasks: p.project_tasks.map((t) => (t.id === id ? { ...t, done_on: doneOn } : t)),
      })),
  )
