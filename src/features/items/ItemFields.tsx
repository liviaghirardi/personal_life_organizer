import type { ReactNode } from 'react'
import { todayISO } from '../../lib/dates'
import type { ItemKind } from '../../lib/db'
import { ReminderPushHint } from '../notifications/ReminderPushHint'
import { AREA_LABELS, AREAS } from './areas'
import {
  fieldId,
  FORM_KINDS,
  type ItemDraft,
  type ItemDraftErrors,
  KIND_LABELS,
  REMINDER_OPTIONS,
} from './itemDraft'
import { RepeatPicker } from './RepeatPicker'

type ItemFieldsProps = {
  /** Prefixo único para os ids dos campos (use useId). */
  id: string
  draft: ItemDraft
  errors: ItemDraftErrors
  onChange: <K extends keyof ItemDraft>(key: K, value: ItemDraft[K]) => void
  /** Mostra lembrete e prioridade (a caixa de entrada não precisa). */
  full?: boolean
}

const LABEL = 'text-muted text-sm'

function Field({
  children,
  htmlFor,
  text,
}: {
  children: ReactNode
  htmlFor: string
  text: ReactNode
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className={LABEL}>
        {text}
      </label>
      {children}
    </div>
  )
}

/** Campos de um item, reaproveitados pela caixa de entrada, pelo editor e pelos módulos. */
export function ItemFields({ id, draft, errors, onChange, full = false }: ItemFieldsProps) {
  const field = 'border-line min-h-11 w-full rounded-xl border bg-surface px-3'
  const optional = <span className="text-muted">(opcional)</span>
  const kinds: ItemKind[] = FORM_KINDS.includes(draft.kind)
    ? FORM_KINDS
    : [...FORM_KINDS, draft.kind]

  const err = (key: keyof ItemDraftErrors) =>
    errors[key] ? (
      <p id={`${id}-${key}-error`} className="text-sm text-plum">
        {errors[key]}
      </p>
    ) : null
  // Um hábito novo já vem repetindo todo dia, a partir de hoje; um lembrete, avisando na hora.
  function chooseKind(k: ItemKind) {
    onChange('kind', k)
    if (k === 'lembrete' && draft.reminderMinutes === null) onChange('reminderMinutes', 0)
    if (k !== 'habito') return
    if (!draft.rrule) onChange('rrule', 'FREQ=DAILY')
    if (!draft.date) onChange('date', todayISO())
  }

  const a11y = (key: keyof ItemDraftErrors) => ({
    id: fieldId(id, key),
    'aria-invalid': errors[key] ? true : undefined,
    'aria-describedby': errors[key] ? `${id}-${key}-error` : undefined,
  })

  return (
    <div className="flex flex-col gap-4">
      <fieldset>
        <legend className={LABEL}>Tipo</legend>
        <div className="mt-1.5 inline-flex flex-wrap rounded-xl bg-porcelain p-1">
          {kinds.map((k) => (
            <label
              key={k}
              className={`flex min-h-10 cursor-pointer items-center rounded-lg px-4 text-sm has-focus-visible:outline-2 has-focus-visible:outline-plum ${
                draft.kind === k ? 'bg-surface font-semibold text-plum shadow-sm' : 'text-muted'
              }`}
            >
              <input
                type="radio"
                name={`${id}-kind`}
                value={k}
                checked={draft.kind === k}
                onChange={() => chooseKind(k)}
                className="sr-only"
              />
              {KIND_LABELS[k]}
            </label>
          ))}
        </div>
      </fieldset>

      <Field htmlFor={fieldId(id, 'title')} text="Nome">
        <input
          {...a11y('title')}
          value={draft.title}
          onChange={(e) => onChange('title', e.target.value)}
          maxLength={300}
          className={field}
        />
        {err('title')}
      </Field>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field htmlFor={`${id}-area`} text="Área">
          <select
            id={`${id}-area`}
            value={draft.area}
            onChange={(e) => onChange('area', e.target.value as ItemDraft['area'])}
            className={field}
          >
            {AREAS.map((a) => (
              <option key={a} value={a}>
                {AREA_LABELS[a]}
              </option>
            ))}
          </select>
        </Field>

        <Field
          htmlFor={fieldId(id, 'date')}
          text={
            <>
              {draft.rrule ? 'Começa em' : 'Dia'}{' '}
              {draft.kind === 'tarefa' && !draft.rrule && optional}
            </>
          }
        >
          <input
            {...a11y('date')}
            type="date"
            value={draft.date}
            onChange={(e) => onChange('date', e.target.value)}
            className={field}
          />
          {err('date')}
        </Field>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <Field
          htmlFor={fieldId(id, 'startTime')}
          text={draft.kind === 'lembrete' ? 'Hora' : <>Início {optional}</>}
        >
          <input
            {...a11y('startTime')}
            type="time"
            value={draft.startTime}
            onChange={(e) => onChange('startTime', e.target.value)}
            className={field}
          />
          {err('startTime')}
        </Field>
        {draft.kind !== 'lembrete' && (
          <Field htmlFor={fieldId(id, 'endTime')} text={<>Fim {optional}</>}>
            <input
              {...a11y('endTime')}
              type="time"
              value={draft.endTime}
              onChange={(e) => onChange('endTime', e.target.value)}
              className={field}
            />
            {err('endTime')}
          </Field>
        )}
      </div>

      <Field htmlFor={`${id}-repeat`} text="Repetir">
        <RepeatPicker
          id={`${id}-repeat`}
          value={draft.rrule}
          onChange={(rrule) => onChange('rrule', rrule)}
          startDate={draft.date || null}
        />
      </Field>

      {full && (
        <Field htmlFor={fieldId(id, 'reminder')} text="Lembrete">
          <select
            {...a11y('reminder')}
            value={draft.reminderMinutes === null ? '' : String(draft.reminderMinutes)}
            onChange={(e) =>
              onChange('reminderMinutes', e.target.value === '' ? null : Number(e.target.value))
            }
            className={field}
          >
            {REMINDER_OPTIONS.map((o) => (
              <option key={o.label} value={o.value === null ? '' : String(o.value)}>
                {o.label}
              </option>
            ))}
          </select>
          {err('reminder')}
          {draft.reminderMinutes !== null && <ReminderPushHint />}
        </Field>
      )}

      <Field htmlFor={`${id}-notes`} text={<>Anotações {optional}</>}>
        <textarea
          id={`${id}-notes`}
          rows={3}
          value={draft.notes}
          onChange={(e) => onChange('notes', e.target.value)}
          className="w-full resize-y rounded-xl border border-line bg-surface px-3 py-2.5"
        />
      </Field>

      {full && (
        <label className="flex min-h-11 cursor-pointer items-center gap-3">
          <input
            type="checkbox"
            checked={draft.isPriority}
            onChange={(e) => onChange('isPriority', e.target.checked)}
            className="size-5 accent-plum"
          />
          <span>Prioridade do dia</span>
        </label>
      )}
    </div>
  )
}
