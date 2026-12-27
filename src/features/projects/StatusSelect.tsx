import { todayISO } from '../../lib/dates'
import type { ProjectStatus } from '../../lib/db'
import { useToast } from '../../ui/useToast'
import { useMoveProject } from './hooks'
import { type ProjectWithTasks, STATUSES } from './projects'

/** Muda a situação sem arrastar: pelo teclado, leitor de tela ou celular. */
export function StatusSelect({
  project,
  className = '',
}: {
  project: ProjectWithTasks
  className?: string
}) {
  const move = useMoveProject()
  const toast = useToast()

  return (
    <select
      aria-label={`Situação de ${project.name}`}
      value={project.status}
      onChange={(e) =>
        move.mutate(
          {
            id: project.id,
            status: e.target.value as ProjectStatus,
            before: null,
            today: todayISO(),
          },
          { onError: () => toast.show('Não deu para mover agora. Tente de novo.') },
        )
      }
      className={`min-h-11 rounded-xl border border-line bg-surface px-2 text-sm ${className}`}
    >
      {STATUSES.map((s) => (
        <option key={s.id} value={s.id}>
          {s.label}
        </option>
      ))}
    </select>
  )
}
