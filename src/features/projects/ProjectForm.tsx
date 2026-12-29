import { type FormEvent, useId, useState } from 'react'
import type { ProjectStatus } from '../../lib/db'
import { Dialog } from '../../ui/Dialog'
import { useToast } from '../../ui/useToast'
import { todayISO } from '../../lib/dates'
import { Field, field } from '../studies/Field'
import { useCreateProject, useUpdateProject } from './hooks'
import { columnOf, parseTags, type ProjectWithTasks, STATUSES, tagsError } from './projects'

/** Criar ou editar um projeto. A situação de um projeto salvo muda no quadro. */
export function ProjectForm({
  project,
  status: initialStatus = 'ideia',
  projects = [],
  onClose,
}: {
  project?: ProjectWithTasks
  status?: ProjectStatus
  /** Todos os projetos, para o novo entrar no fim da coluna. */
  projects?: ProjectWithTasks[]
  onClose: () => void
}) {
  const id = useId()
  const [name, setName] = useState(project?.name ?? '')
  const [description, setDescription] = useState(project?.description ?? '')
  const [tags, setTags] = useState(project?.tags.join(', ') ?? '')
  const [targetDate, setTargetDate] = useState(project?.target_date ?? '')
  const [status, setStatus] = useState(initialStatus)
  const [errors, setErrors] = useState<{ name?: string; tags?: string }>({})
  const [serverError, setServerError] = useState<string | null>(null)
  const create = useCreateProject()
  const update = useUpdateProject()
  const toast = useToast()
  const saving = create.isPending || update.isPending

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const parsed = parseTags(tags)
    const found = {
      name: name.trim() ? undefined : 'Dê um nome para o projeto.',
      tags: tagsError(parsed),
    }
    setErrors(found)
    if (found.name || found.tags) {
      document.getElementById(`${id}-${found.name ? 'name' : 'tags'}`)?.focus()
      return
    }
    setServerError(null)
    const values = {
      name: name.trim(),
      description: description.trim() || null,
      tags: parsed,
      target_date: targetDate || null,
    }
    try {
      if (project) {
        await update.mutateAsync({ id: project.id, changes: values })
        toast.show('Projeto atualizado.')
      } else {
        const last = columnOf(projects, status).at(-1)
        await create.mutateAsync({
          ...values,
          status,
          completed_on: status === 'concluido' ? todayISO() : null,
          position: last ? last.position + 1 : 0,
        })
        toast.show('Projeto criado.')
      }
      onClose()
    } catch {
      setServerError('Não deu para salvar agora. Confira sua conexão e tente de novo.')
    }
  }

  return (
    <Dialog title={project ? 'Editar projeto' : 'Novo projeto'} onClose={onClose}>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <Field id={`${id}-name`} label="Nome" error={errors.name}>
          <input
            id={`${id}-name`}
            data-autofocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={200}
            aria-invalid={errors.name ? true : undefined}
            aria-describedby={errors.name ? `${id}-name-error` : undefined}
            placeholder="Ex.: Caderno de receitas"
            className={field}
          />
        </Field>
        <Field id={`${id}-description`} label="Descrição" optional>
          <textarea
            id={`${id}-description`}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            maxLength={5000}
            className="w-full rounded-xl border border-line bg-surface px-3 py-2"
          />
        </Field>
        <Field id={`${id}-tags`} label="Marcadores" optional error={errors.tags}>
          <input
            id={`${id}-tags`}
            value={tags}
            onChange={(e) => setTags(e.target.value)}
            aria-invalid={errors.tags ? true : undefined}
            aria-describedby={errors.tags ? `${id}-tags-error` : undefined}
            placeholder="Separados por vírgula: design, carreira"
            className={field}
          />
        </Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {!project && (
            <Field id={`${id}-status`} label="Situação">
              <select
                id={`${id}-status`}
                value={status}
                onChange={(e) => setStatus(e.target.value as ProjectStatus)}
                className={field}
              >
                {STATUSES.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Field id={`${id}-date`} label="Previsão" optional>
            <input
              id={`${id}-date`}
              type="date"
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
              className={field}
            />
          </Field>
        </div>

        {serverError && (
          <p role="alert" className="text-sm text-plum">
            {serverError}
          </p>
        )}

        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="min-h-11 rounded-xl px-4 text-sm">
            Cancelar
          </button>
          <button
            type="submit"
            disabled={saving}
            className="min-h-11 rounded-xl bg-plum px-5 text-sm font-medium text-on-accent hover:bg-deep-aubergine disabled:opacity-60"
          >
            {saving ? 'Salvando…' : 'Salvar'}
          </button>
        </div>
      </form>
    </Dialog>
  )
}
