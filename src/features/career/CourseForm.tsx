import { FileText, Trash2, Upload } from 'lucide-react'
import { type FormEvent, useId, useRef, useState } from 'react'
import { useAuth } from '../../lib/auth'
import type { ISODate } from '../../lib/dates'
import type { CareerCourse } from '../../lib/db'
import { Dialog } from '../../ui/Dialog'
import { useToast } from '../../ui/useToast'
import { Field, field } from '../studies/Field'
import { certificateProblem, type CourseDraft, type CourseErrors, readCourseDraft } from './courses'
import { useDeleteCareerCourse, useSaveCareerCourse } from './hooks'

/** Cadastrar ou editar um curso: progresso, conclusão e certificado. */
export function CourseForm({
  course,
  today,
  onClose,
}: {
  course?: CareerCourse
  today: ISODate
  onClose: () => void
}) {
  const id = useId()
  const { user } = useAuth()
  const [draft, setDraft] = useState<CourseDraft>(() => ({
    name: course?.name ?? '',
    institution: course?.institution ?? '',
    hours: course?.hours ? String(course.hours) : '',
    progress: String(course?.progress ?? 0),
    // Ao chegar em 100%, a data sugerida é hoje; curso já concluído sem data continua sem.
    completed_on: course?.progress === 100 ? (course.completed_on ?? '') : today,
  }))
  const [errors, setErrors] = useState<CourseErrors>({})
  // undefined = não mexer no certificado; null = tirar.
  const [file, setFile] = useState<File | null | undefined>(undefined)
  const [fileError, setFileError] = useState<string | null>(null)
  const [serverError, setServerError] = useState<string | null>(null)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const save = useSaveCareerCourse()
  const remove = useDeleteCareerCourse()
  const toast = useToast()
  const certificate = file === undefined ? course?.certificate_name : file?.name

  const bind = (key: keyof CourseDraft) => ({
    id: `${id}-${key}`,
    value: draft[key],
    onChange: (e: { target: { value: string } }) => {
      const { value } = e.target
      setDraft((d) => ({ ...d, [key]: value }))
      setErrors((old) => ({ ...old, [key]: undefined }))
    },
    'aria-invalid': errors[key] ? true : undefined,
    'aria-describedby': errors[key] ? `${id}-${key}-error` : undefined,
    className: field,
  })

  function pick(picked: File | undefined) {
    if (!picked) return
    const problem = certificateProblem(picked)
    setFileError(problem)
    if (!problem) setFile(picked)
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!user) return
    const read = readCourseDraft(draft, today)
    setErrors(read.errors ?? {})
    if (!read.values) {
      document.getElementById(`${id}-${Object.keys(read.errors)[0]}`)?.focus()
      return
    }
    setServerError(null)
    try {
      await save.mutateAsync({ userId: user.id, course, values: read.values, certificate: file })
      toast.show(course ? 'Curso atualizado.' : 'Curso guardado.')
      onClose()
    } catch {
      setServerError('Não deu para salvar agora. Confira sua conexão e tente de novo.')
    }
  }

  async function onDelete() {
    if (!course) return
    try {
      await remove.mutateAsync(course)
      toast.show('Curso excluído.')
      onClose()
    } catch {
      setConfirmingDelete(false)
      setServerError('Não deu para excluir agora. Confira sua conexão e tente de novo.')
    }
  }

  return (
    <Dialog title={course ? 'Editar curso' : 'Novo curso'} onClose={onClose}>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <Field id={`${id}-name`} label="Curso" error={errors.name}>
          <input {...bind('name')} data-autofocus maxLength={200} />
        </Field>
        <Field id={`${id}-institution`} label="Instituição" optional>
          <input {...bind('institution')} maxLength={200} placeholder="Ex.: Alura, Senac" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field id={`${id}-hours`} label="Carga horária (h)" optional error={errors.hours}>
            <input {...bind('hours')} inputMode="numeric" maxLength={5} />
          </Field>
          <Field id={`${id}-progress`} label="Progresso (%)" error={errors.progress}>
            <input {...bind('progress')} type="number" min={0} max={100} />
          </Field>
        </div>
        {draft.progress.trim() === '100' && (
          <Field
            id={`${id}-completed_on`}
            label="Concluído em"
            optional
            error={errors.completed_on}
          >
            <input {...bind('completed_on')} type="date" max={today} />
          </Field>
        )}

        <div role="group" aria-labelledby={`${id}-cert`} className="flex flex-col gap-1.5">
          <p id={`${id}-cert`} className="text-sm text-muted">
            Certificado <span className="text-muted/80">(opcional, PDF ou imagem até 50 MB)</span>
          </p>
          {certificate && (
            <p className="flex min-w-0 items-center gap-2 text-sm">
              <FileText size={16} strokeWidth={1.6} aria-hidden="true" className="shrink-0" />
              <span className="truncate">{certificate}</span>
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => input.current?.click()}
              className="flex min-h-11 items-center gap-2 rounded-xl border border-line px-4 text-sm hover:border-soft-lilac"
            >
              <Upload size={16} strokeWidth={1.6} aria-hidden="true" />
              {certificate ? 'Trocar arquivo' : 'Escolher arquivo'}
            </button>
            {certificate && (
              <button
                type="button"
                onClick={() => setFile(course?.certificate_path ? null : undefined)}
                className="min-h-11 rounded-xl px-3 text-sm text-plum hover:bg-porcelain"
              >
                Tirar certificado
              </button>
            )}
          </div>
          <input
            ref={input}
            type="file"
            accept="application/pdf,image/*"
            aria-label="Enviar certificado"
            className="sr-only"
            tabIndex={-1}
            onChange={(e) => {
              pick(e.target.files?.[0])
              e.target.value = ''
            }}
          />
          {fileError && (
            <p role="alert" className="text-sm text-plum">
              {fileError}
            </p>
          )}
        </div>

        {serverError && (
          <p role="alert" className="text-sm text-plum">
            {serverError}
          </p>
        )}

        {confirmingDelete ? (
          <div
            role="group"
            aria-label="Confirmar exclusão"
            className="flex flex-col gap-3 rounded-xl border border-rose-dust/60 bg-rose-dust/10 p-3"
          >
            <p className="text-sm">
              Excluir {course?.name}
              {course?.certificate_path && ' e o certificado'}?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmingDelete(false)}
                className="min-h-11 rounded-xl px-4 text-sm"
              >
                Manter
              </button>
              <button
                type="button"
                onClick={onDelete}
                disabled={remove.isPending}
                className="min-h-11 rounded-xl bg-plum px-4 text-sm font-medium text-on-accent hover:bg-deep-aubergine disabled:opacity-60"
              >
                {remove.isPending ? 'Excluindo…' : 'Excluir'}
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2">
            {course ? (
              <button
                type="button"
                onClick={() => setConfirmingDelete(true)}
                className="flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm text-plum hover:bg-rose-dust/15"
              >
                <Trash2 size={16} strokeWidth={1.6} aria-hidden="true" />
                Excluir
              </button>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <button type="button" onClick={onClose} className="min-h-11 rounded-xl px-4 text-sm">
                Cancelar
              </button>
              <button
                type="submit"
                disabled={save.isPending}
                className="min-h-11 rounded-xl bg-plum px-5 text-sm font-medium text-on-accent hover:bg-deep-aubergine disabled:opacity-60"
              >
                {save.isPending ? 'Salvando…' : 'Salvar'}
              </button>
            </div>
          </div>
        )}
      </form>
    </Dialog>
  )
}
