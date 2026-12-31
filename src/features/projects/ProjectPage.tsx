import { CalendarDays, ChevronLeft, Pencil, Trash2 } from 'lucide-react'
import { type FormEvent, useId, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { todayISO } from '../../lib/dates'
import { Dialog } from '../../ui/Dialog'
import { celebrate } from '../../ui/celebrate'
import { useToast } from '../../ui/useToast'
import { shortDate } from '../career/feedbacks'
import { Field, field } from '../studies/Field'
import { ProgressBar } from '../studies/ProgressBar'
import {
  useCreateTask,
  useDeleteProject,
  useDeleteTask,
  useProjects,
  useToggleTask,
  useUpdateTask,
} from './hooks'
import { ProjectForm } from './ProjectForm'
import {
  byPosition,
  projectDate,
  progressLabel,
  type ProjectWithTasks,
  taskProgress,
  type TaskWithItem,
} from './projects'
import { Tags } from './ProjectsPage'
import { StatusSelect } from './StatusSelect'

const card = 'rounded-card border border-line bg-surface p-5'
const SAVE_ERROR = 'Não deu para salvar agora. Tente de novo.'

/** Um projeto com as tarefas dele. */
export function ProjectPage() {
  const { id } = useParams()
  const projects = useProjects()
  const project = projects.data?.find((p) => p.id === id)

  return (
    <section aria-labelledby="projeto-titulo">
      <Link
        to="/projetos"
        className="inline-flex min-h-11 items-center gap-1 text-sm text-muted hover:text-plum"
      >
        <ChevronLeft size={16} strokeWidth={1.8} aria-hidden="true" />
        Projetos
      </Link>
      {project ? (
        <ProjectView project={project} />
      ) : projects.isError ? (
        <div className={`${card} mt-2`}>
          <h1 id="projeto-titulo" className="text-base">
            Não deu para carregar o projeto agora.
          </h1>
          <button
            type="button"
            onClick={() => void projects.refetch()}
            className="mt-3 min-h-11 font-medium text-plum underline-offset-4 hover:underline"
          >
            Tentar de novo
          </button>
        </div>
      ) : projects.isPending ? (
        <p id="projeto-titulo" role="status" className="text-muted">
          Carregando o projeto…
        </p>
      ) : (
        <>
          <h1 id="projeto-titulo" className="mt-2 font-display text-2xl font-semibold">
            Projeto não encontrado
          </h1>
          <p className="mt-2 text-muted">Ele pode ter sido excluído.</p>
        </>
      )}
    </section>
  )
}

function ProjectView({ project: p }: { project: ProjectWithTasks }) {
  const [open, setOpen] = useState<'edit' | 'delete' | null>(null)
  const progress = taskProgress(p.project_tasks)

  return (
    <div className="mt-1 flex flex-col gap-5">
      <header className="flex flex-col gap-3">
        <Tags tags={p.tags} />
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h1
            id="projeto-titulo"
            className="min-w-0 font-display text-2xl leading-tight font-semibold break-words md:text-3xl"
          >
            {p.name}
          </h1>
          <div className="flex flex-wrap items-center gap-2">
            <StatusSelect project={p} />
            <button
              type="button"
              onClick={() => setOpen('edit')}
              className="flex min-h-11 items-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-medium hover:bg-lavender-mist"
            >
              <Pencil size={15} strokeWidth={1.6} aria-hidden="true" />
              Editar
            </button>
            <button
              type="button"
              onClick={() => setOpen('delete')}
              aria-label="Excluir projeto"
              className="flex size-11 items-center justify-center rounded-xl text-plum hover:bg-rose-dust/15"
            >
              <Trash2 size={16} strokeWidth={1.6} aria-hidden="true" />
            </button>
          </div>
        </div>
        <p className="text-sm text-muted">{projectDate(p)}</p>
        {p.description && <p className="break-words whitespace-pre-line">{p.description}</p>}
      </header>

      <section aria-labelledby="tarefas-titulo" className={card}>
        <h2 id="tarefas-titulo" className="font-display text-base font-semibold">
          Tarefas
        </h2>
        {progress.total > 0 ? (
          <div className="mt-3">
            <ProgressBar progress={progress} label={progressLabel(progress)} />
          </div>
        ) : (
          <p className="mt-2 text-sm text-muted">
            Qual é o primeiro passo? Com uma data, a tarefa aparece também na agenda.
          </p>
        )}
        <ul className="mt-2">
          {byPosition(p.project_tasks).map((t) => (
            <TaskRow key={t.id} task={t} />
          ))}
        </ul>
        <AddTask projectId={p.id} />
      </section>

      {open === 'edit' && <ProjectForm project={p} onClose={() => setOpen(null)} />}
      {open === 'delete' && <DeleteProject project={p} onClose={() => setOpen(null)} />}
    </div>
  )
}

function TaskRow({ task: t }: { task: TaskWithItem }) {
  const [editing, setEditing] = useState(false)
  const toggle = useToggleTask()
  const toast = useToast()

  return (
    <li className="flex items-center gap-2 border-b border-line-soft py-1 last:border-b-0">
      <label className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3">
        <input
          type="checkbox"
          checked={t.done_on !== null}
          onChange={(e) => {
            if (e.target.checked) celebrate(e.target)
            toggle.mutate(
              { id: t.id, doneOn: e.target.checked ? todayISO() : null },
              { onError: () => toast.show(SAVE_ERROR) },
            )
          }}
          className="size-4 shrink-0 accent-plum"
        />
        <span className={`min-w-0 break-words ${t.done_on ? 'text-muted line-through' : ''}`}>
          {t.title}
        </span>
      </label>
      {t.items?.date && (
        <span className="flex shrink-0 items-center gap-1 text-xs text-muted">
          <CalendarDays size={14} strokeWidth={1.6} aria-hidden="true" />
          {shortDate(t.items.date)}
        </span>
      )}
      <button
        type="button"
        onClick={() => setEditing(true)}
        aria-label={`Editar ${t.title}`}
        className="flex size-11 shrink-0 items-center justify-center rounded-xl text-muted hover:bg-porcelain"
      >
        <Pencil size={16} strokeWidth={1.6} aria-hidden="true" />
      </button>
      {editing && <TaskForm task={t} onClose={() => setEditing(false)} />}
    </li>
  )
}

function AddTask({ projectId }: { projectId: string }) {
  const id = useId()
  const [title, setTitle] = useState('')
  const [date, setDate] = useState('')
  const [error, setError] = useState<string>()
  const create = useCreateTask()
  const toast = useToast()

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (create.isPending) return
    if (!title.trim()) {
      setError('Escreva a tarefa.')
      document.getElementById(`${id}-title`)?.focus()
      return
    }
    setError(undefined)
    try {
      await create.mutateAsync({ projectId, title: title.trim(), date: date || null })
      if (date) toast.show('Tarefa na agenda.')
      setTitle('')
      setDate('')
      document.getElementById(`${id}-title`)?.focus()
    } catch {
      toast.show(SAVE_ERROR)
    }
  }

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto_auto] sm:items-start"
    >
      <Field id={`${id}-title`} label="Nova tarefa" error={error}>
        <input
          id={`${id}-title`}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={300}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-title-error` : undefined}
          className={field}
        />
      </Field>
      <Field id={`${id}-date`} label="Data" optional>
        <input
          id={`${id}-date`}
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className={field}
        />
      </Field>
      <button
        type="submit"
        disabled={create.isPending}
        className="min-h-11 rounded-xl bg-plum px-5 text-sm font-medium text-on-accent hover:bg-deep-aubergine disabled:opacity-60 sm:mt-[26px]"
      >
        Adicionar
      </button>
    </form>
  )
}

function TaskForm({ task, onClose }: { task: TaskWithItem; onClose: () => void }) {
  const id = useId()
  const [title, setTitle] = useState(task.title)
  const [date, setDate] = useState(task.items?.date ?? '')
  const [error, setError] = useState<string>()
  const [serverError, setServerError] = useState<string | null>(null)
  const update = useUpdateTask()
  const remove = useDeleteTask()
  const toast = useToast()
  const busy = update.isPending || remove.isPending

  async function save(action: () => Promise<unknown>, message: string) {
    setServerError(null)
    try {
      await action()
      toast.show(message)
      onClose()
    } catch {
      setServerError('Não deu para salvar agora. Confira sua conexão e tente de novo.')
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!title.trim()) {
      setError('Escreva a tarefa.')
      document.getElementById(`${id}-title`)?.focus()
      return
    }
    setError(undefined)
    void save(
      () => update.mutateAsync({ id: task.id, title: title.trim(), date: date || null }),
      'Tarefa atualizada.',
    )
  }

  return (
    <Dialog title="Editar tarefa" onClose={onClose}>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <Field id={`${id}-title`} label="Tarefa" error={error}>
          <input
            id={`${id}-title`}
            data-autofocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={300}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-title-error` : undefined}
            className={field}
          />
        </Field>
        <Field id={`${id}-date`} label="Data" optional>
          <input
            id={`${id}-date`}
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            aria-describedby={`${id}-date-hint`}
            className={field}
          />
          <p id={`${id}-date-hint`} className="text-sm text-muted">
            Com data, a tarefa aparece na agenda. Sem data, ela fica só aqui.
          </p>
        </Field>
        {serverError && (
          <p role="alert" className="text-sm text-plum">
            {serverError}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void save(() => remove.mutateAsync(task.id), 'Tarefa excluída.')}
            className="flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm text-plum hover:bg-rose-dust/15 disabled:opacity-60"
          >
            <Trash2 size={16} strokeWidth={1.6} aria-hidden="true" />
            Excluir
          </button>
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="min-h-11 rounded-xl px-4 text-sm">
              Cancelar
            </button>
            <button
              type="submit"
              disabled={busy}
              className="min-h-11 rounded-xl bg-plum px-5 text-sm font-medium text-on-accent hover:bg-deep-aubergine disabled:opacity-60"
            >
              Salvar
            </button>
          </div>
        </div>
      </form>
    </Dialog>
  )
}

function DeleteProject({ project, onClose }: { project: ProjectWithTasks; onClose: () => void }) {
  const [failed, setFailed] = useState(false)
  const remove = useDeleteProject()
  const toast = useToast()
  const navigate = useNavigate()

  async function onDelete() {
    setFailed(false)
    try {
      await remove.mutateAsync(project.id)
      toast.show('Projeto excluído.')
      void navigate('/projetos', { replace: true })
    } catch {
      setFailed(true)
    }
  }

  return (
    <Dialog title="Excluir projeto" onClose={onClose}>
      <p>
        Excluir {project.name}? As tarefas vão junto, e as que têm data saem da agenda. Para só dar
        um tempo, mude a situação para Pausado.
      </p>
      {failed && (
        <p role="alert" className="mt-3 text-sm text-plum">
          Não deu para excluir agora. Confira sua conexão e tente de novo.
        </p>
      )}
      <div className="mt-5 flex justify-end gap-2">
        <button
          type="button"
          data-autofocus
          onClick={onClose}
          className="min-h-11 rounded-xl px-4 text-sm"
        >
          Manter
        </button>
        <button
          type="button"
          onClick={() => void onDelete()}
          disabled={remove.isPending}
          className="min-h-11 rounded-xl bg-plum px-4 text-sm font-medium text-on-accent hover:bg-deep-aubergine disabled:opacity-60"
        >
          {remove.isPending ? 'Excluindo…' : 'Excluir'}
        </button>
      </div>
    </Dialog>
  )
}
