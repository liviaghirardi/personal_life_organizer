import { Trash2 } from 'lucide-react'
import { type FormEvent, useId, useState } from 'react'
import type { Doctor } from '../../lib/db'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { Field, Input, Select } from '../../ui/Field'
import { field } from '../../ui/styles'
import { useToast } from '../../ui/useToast'
import { useCreateDoctor, useDeleteDoctor, useUpdateDoctor } from './hooks'

type Draft = {
  specialty: string
  doctorName: string
  contact: string
  interval: string
  notes: string
}
type Errors = Partial<Record<'specialty' | 'interval', string>>

/** Intervalos comuns; "outro" deixa digitar. */
const INTERVALS = [
  { value: '', label: 'Sem retorno periódico' },
  { value: '3', label: 'A cada 3 meses' },
  { value: '6', label: 'A cada 6 meses' },
  { value: '12', label: 'Todo ano' },
  { value: '24', label: 'A cada 2 anos' },
  { value: 'outro', label: 'Outro intervalo' },
]

/** Criar ou editar uma especialidade acompanhada. */
export function DoctorForm({ doctor, onClose }: { doctor?: Doctor; onClose: () => void }) {
  const id = useId()
  const initialInterval = doctor?.interval_months ? String(doctor.interval_months) : ''
  const [draft, setDraft] = useState<Draft>(() => ({
    specialty: doctor?.specialty ?? '',
    doctorName: doctor?.doctor_name ?? '',
    contact: doctor?.contact ?? '',
    interval: initialInterval,
    notes: doctor?.notes ?? '',
  }))
  const [custom, setCustom] = useState(
    () => initialInterval !== '' && !INTERVALS.some((i) => i.value === initialInterval),
  )
  const [errors, setErrors] = useState<Errors>({})
  const [serverError, setServerError] = useState<string | null>(null)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const create = useCreateDoctor()
  const update = useUpdateDoctor()
  const remove = useDeleteDoctor()
  const toast = useToast()
  const saving = create.isPending || update.isPending

  const set = (key: keyof Draft) => (value: string) => {
    setDraft((d) => ({ ...d, [key]: value }))
    setErrors((e) => (key in e ? { ...e, [key]: undefined } : e))
  }
  const a11y = (key: keyof Errors) => ({
    id: `${id}-${key}`,
    'aria-invalid': errors[key] ? true : undefined,
    'aria-describedby': errors[key] ? `${id}-${key}-error` : undefined,
  })

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const found: Errors = {}
    if (!draft.specialty.trim()) found.specialty = 'Qual é a especialidade?'
    const interval = draft.interval.trim()
    if (
      interval &&
      !(/^\d{1,2}$/.test(interval) && Number(interval) >= 1 && Number(interval) <= 60)
    )
      found.interval = 'Use de 1 a 60 meses.'
    setErrors(found)
    const first = Object.keys(found)[0]
    if (first) {
      document.getElementById(`${id}-${first}`)?.focus()
      return
    }
    setServerError(null)
    const values = {
      specialty: draft.specialty.trim(),
      doctor_name: draft.doctorName.trim() || null,
      contact: draft.contact.trim() || null,
      interval_months: interval ? Number(interval) : null,
      notes: draft.notes.trim() || null,
    }
    try {
      if (doctor) {
        await update.mutateAsync({ id: doctor.id, changes: values })
        toast.show('Especialidade atualizada.')
      } else {
        await create.mutateAsync(values)
        toast.show('Especialidade adicionada. Registre a última consulta para calcular o retorno.')
      }
      onClose()
    } catch {
      setServerError('Não deu para salvar agora. Confira sua conexão e tente de novo.')
    }
  }

  async function onDelete() {
    if (!doctor) return
    try {
      await remove.mutateAsync(doctor.id)
      toast.show('Especialidade excluída.')
      onClose()
    } catch {
      setConfirmingDelete(false)
      setServerError('Não deu para excluir agora. Confira sua conexão e tente de novo.')
    }
  }

  return (
    <Dialog title={doctor ? 'Editar especialidade' : 'Nova especialidade'} onClose={onClose}>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field id={`${id}-specialty`} label="Especialidade" error={errors.specialty}>
            <Input
              {...a11y('specialty')}
              data-autofocus
              value={draft.specialty}
              onChange={(e) => set('specialty')(e.target.value)}
              maxLength={80}
              placeholder="Ex.: Dermatologia, dentista"
            />
          </Field>
          <Field id={`${id}-doctor`} label="Médico ou clínica" optional>
            <Input
              id={`${id}-doctor`}
              value={draft.doctorName}
              onChange={(e) => set('doctorName')(e.target.value)}
              maxLength={120}
            />
          </Field>
        </div>
        <Field id={`${id}-contact`} label="Contato" optional>
          <Input
            id={`${id}-contact`}
            value={draft.contact}
            onChange={(e) => set('contact')(e.target.value)}
            maxLength={200}
            placeholder="Telefone, endereço ou site"
          />
        </Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field id={`${id}-interval-choice`} label="Retorno">
            <Select
              id={`${id}-interval-choice`}
              value={custom ? 'outro' : draft.interval}
              onChange={(e) => {
                const value = e.target.value
                setCustom(value === 'outro')
                set('interval')(value === 'outro' ? draft.interval : value)
              }}
            >
              {INTERVALS.map((i) => (
                <option key={i.value} value={i.value}>
                  {i.label}
                </option>
              ))}
            </Select>
          </Field>
          {custom && (
            <Field id={`${id}-interval`} label="A cada quantos meses" error={errors.interval}>
              <Input
                {...a11y('interval')}
                inputMode="numeric"
                value={draft.interval}
                onChange={(e) => set('interval')(e.target.value)}
                maxLength={2}
              />
            </Field>
          )}
        </div>
        <p className="-mt-2 text-sm text-muted">
          Com retorno, o LUNÉ põe na agenda um lembrete para marcar a próxima consulta, uma semana
          antes da data.
        </p>
        <Field id={`${id}-notes`} label="Observações" optional>
          <textarea
            id={`${id}-notes`}
            value={draft.notes}
            onChange={(e) => set('notes')(e.target.value)}
            maxLength={2000}
            rows={2}
            className={`${field} py-2`}
          />
        </Field>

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
              Excluir {doctor?.specialty}? As consultas registradas e os lembretes na agenda também
              saem.
            </p>
            <div className="flex justify-end gap-2">
              <Button onClick={() => setConfirmingDelete(false)} variant="quiet">
                Manter
              </Button>
              <Button onClick={onDelete} disabled={remove.isPending}>
                {remove.isPending ? 'Excluindo…' : 'Excluir'}
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2">
            {doctor ? (
              <Button onClick={() => setConfirmingDelete(true)} variant="danger" size="sm">
                <Trash2 size={16} strokeWidth={1.6} aria-hidden="true" />
                Excluir
              </Button>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <Button onClick={onClose} variant="quiet">
                Cancelar
              </Button>
              <Button type="submit" disabled={saving} size="lg">
                {saving ? 'Salvando…' : 'Salvar'}
              </Button>
            </div>
          </div>
        )}
      </form>
    </Dialog>
  )
}
