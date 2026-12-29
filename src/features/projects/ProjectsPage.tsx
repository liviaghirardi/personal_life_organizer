import { ListChecks, Plus } from 'lucide-react'
import { type DragEvent, useState } from 'react'
import { Link } from 'react-router'
import { todayISO } from '../../lib/dates'
import type { ProjectStatus } from '../../lib/db'
import { useToast } from '../../ui/useToast'
import { ProgressBar } from '../studies/ProgressBar'
import { useMoveProject, useProjects } from './hooks'
import { ProjectForm } from './ProjectForm'
import {
  columnOf,
  nextTask,
  projectDate,
  progressLabel,
  type ProjectWithTasks,
  STATUSES,
  summary,
  taskProgress,
} from './projects'
import { StatusSelect } from './StatusSelect'

/** Onde o cartão vai cair: na coluna, antes de outro cartão ou no fim (null). */
type Drop = { status: ProjectStatus; before: string | null }

/** Projetos pessoais: quadro por situação, da ideia à conclusão. */
export function ProjectsPage() {
  const projects = useProjects()
  const [adding, setAdding] = useState<ProjectStatus | null>(null)
  const list = projects.data ?? []

  return (
    <section aria-labelledby="projetos-titulo" className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-muted">Projetos pessoais</p>
          <h1
            id="projetos-titulo"
            className="mt-1 font-display text-2xl leading-tight font-semibold md:text-3xl"
          >
            Ideias que viram coisas
          </h1>
          <p className="mt-1 text-sm text-muted">
            {[summary(list, todayISO()), 'Um passo de cada vez.'].filter(Boolean).join('. ')}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setAdding('ideia')}
          className="flex min-h-11 items-center gap-2 rounded-xl bg-plum px-4 text-sm font-medium text-on-accent hover:bg-deep-aubergine"
        >
          <Plus size={16} strokeWidth={2} aria-hidden="true" />
          Novo projeto
        </button>
      </header>

      {projects.isError ? (
        <div className="rounded-card border border-line bg-surface p-5">
          <p>Não deu para carregar seus projetos agora.</p>
          <button
            type="button"
            onClick={() => void projects.refetch()}
            className="mt-3 min-h-11 rounded-xl border border-line px-4 text-sm hover:border-soft-lilac"
          >
            Tentar de novo
          </button>
        </div>
      ) : projects.isPending ? (
        <p className="text-muted">Carregando…</p>
      ) : (
        <Board projects={list} onAdd={setAdding} />
      )}

      {adding && <ProjectForm status={adding} projects={list} onClose={() => setAdding(null)} />}
    </section>
  )
}

function Board({
  projects,
  onAdd,
}: {
  projects: ProjectWithTasks[]
  onAdd: (status: ProjectStatus) => void
}) {
  const [dragged, setDragged] = useState<string | null>(null)
  const [drop, setDrop] = useState<Drop | null>(null)
  const move = useMoveProject()
  const toast = useToast()

  function over(e: DragEvent, target: Drop) {
    if (!dragged) return
    e.preventDefault()
    e.stopPropagation()
    if (drop?.status !== target.status || drop.before !== target.before) setDrop(target)
  }

  function onDrop(e: DragEvent) {
    e.preventDefault()
    if (dragged && drop && drop.before !== dragged) {
      move.mutate(
        { id: dragged, ...drop, today: todayISO() },
        { onError: () => toast.show('Não deu para mover agora. Tente de novo.') },
      )
    }
    end()
  }

  function end() {
    setDragged(null)
    setDrop(null)
  }

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4 xl:items-start">
      {STATUSES.map((s) => {
        const cards = columnOf(projects, s.id)
        const target = dragged && drop?.status === s.id
        return (
          <section
            key={s.id}
            aria-labelledby={`coluna-${s.id}`}
            onDragOver={(e) => over(e, { status: s.id, before: null })}
            onDrop={onDrop}
            className={`flex flex-col gap-3 rounded-card p-3.5 ${target ? 'bg-lavender-mist' : 'bg-lilac-wash'}`}
          >
            <div className="flex items-center gap-2 px-1">
              <span aria-hidden="true" className={`size-2 rounded-full ${s.dot}`} />
              <h2 id={`coluna-${s.id}`} className="flex-1 font-display text-sm font-semibold">
                {s.column}
              </h2>
              <span className="text-xs text-muted tabular-nums">{cards.length}</span>
            </div>
            {cards.length > 0 && (
              <ul className="flex flex-col gap-3">
                {cards.map((p, i) => (
                  <li
                    key={p.id}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.effectAllowed = 'move'
                      e.dataTransfer.setData('text/plain', p.name)
                      setDragged(p.id)
                    }}
                    onDragEnd={end}
                    onDragOver={(e) => {
                      // Na metade de baixo do cartão, cai depois dele.
                      const box = e.currentTarget.getBoundingClientRect()
                      const after = e.clientY > box.top + box.height / 2
                      over(e, { status: s.id, before: after ? (cards[i + 1]?.id ?? null) : p.id })
                    }}
                    className={`cursor-grab rounded-tile border bg-surface p-4 shadow-sm ${
                      dragged === p.id ? 'opacity-50' : ''
                    } ${target && drop.before === p.id ? 'border-t-2 border-line border-t-plum' : 'border-line'}`}
                  >
                    <ProjectCard project={p} />
                  </li>
                ))}
              </ul>
            )}
            <button
              type="button"
              onClick={() => onAdd(s.id)}
              aria-label={`Adicionar em ${s.column}`}
              className="min-h-11 rounded-xl border border-dashed border-lilac-line text-sm font-medium text-plum hover:bg-surface"
            >
              + Adicionar
            </button>
          </section>
        )
      })}
    </div>
  )
}

export function Tags({ tags }: { tags: string[] }) {
  if (tags.length === 0) return null
  return (
    <ul aria-label="Marcadores" className="flex flex-wrap gap-1.5">
      {tags.map((t) => (
        <li key={t} className="rounded-full bg-lavender-mist px-2 py-0.5 text-[11px] font-medium">
          {t}
        </li>
      ))}
    </ul>
  )
}

function ProjectCard({ project: p }: { project: ProjectWithTasks }) {
  const progress = taskProgress(p.project_tasks)
  const next = nextTask(p.project_tasks)
  return (
    <div className="flex flex-col gap-2">
      <Tags tags={p.tags} />
      <h3 className="font-display text-[15px] font-semibold break-words">
        <Link to={`/projetos/${p.id}`} draggable={false} className="hover:text-plum">
          {p.name}
        </Link>
      </h3>
      {p.description && (
        <p className="line-clamp-3 text-[13px] leading-snug break-words text-muted">
          {p.description}
        </p>
      )}
      {progress.total > 0 && (
        <ProgressBar progress={progress} label={progressLabel(progress)} size="sm" />
      )}
      <p className="text-xs text-muted">{projectDate(p)}</p>
      {next && (
        <p className="flex items-start gap-1.5 text-xs break-words text-muted">
          <ListChecks size={14} strokeWidth={1.7} aria-hidden="true" className="shrink-0" />
          <span className="min-w-0">Próxima: {next.title}</span>
        </p>
      )}
      <StatusSelect project={p} className="mt-1" />
    </div>
  )
}
