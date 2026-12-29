import { X } from 'lucide-react'
import { type FormEvent, type ReactNode, useId, useState } from 'react'
import { addDays, type ISODate } from '../../lib/dates'
import { Dialog } from '../../ui/Dialog'
import { useToast } from '../../ui/useToast'
import type { AdjustMode, ContestDetail, ScheduleResult } from './api'
import { shortDate } from './contest'
import { useApplySchedule, usePreviewSchedule } from './hooks'
import {
  addSkipDate,
  type AdjustDraft,
  adjustOptions,
  changesByDay,
  changesText,
  dayText,
  emptyAdjustDraft,
  MODE_HINTS,
  MODE_LABELS,
  nextSkipSuggestion,
} from './schedule'

const input = 'min-h-11 rounded-xl border border-line bg-surface px-3 text-sm'
const MODES: AdjustMode[] = ['empurrar', 'redistribuir', 'pular']

/**
 * Reajustar o cronograma em três passos: escolher o jeito, ver a prévia e
 * aplicar. Itens concluídos nunca mudam; o último reajuste pode ser desfeito.
 */
export function AdjustScheduleDialog({
  contest,
  today,
  onClose,
}: {
  contest: ContestDetail
  today: ISODate
  onClose: () => void
}) {
  const id = useId()
  const [draft, setDraft] = useState<AdjustDraft>(() => emptyAdjustDraft(today))
  const [skipDay, setSkipDay] = useState(() => nextSkipSuggestion([], today))
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<ScheduleResult | null>(null)
  const preview = usePreviewSchedule(contest.id)
  const apply = useApplySchedule(contest.id)
  const toast = useToast()

  function change(patch: Partial<AdjustDraft>) {
    setDraft((d) => ({ ...d, ...patch }))
    setResult(null)
    setError(null)
  }

  async function onPreview(e: FormEvent) {
    e.preventDefault()
    const built = adjustOptions(draft, contest.exam_date)
    if ('error' in built) {
      setError(built.error)
      return
    }
    setError(null)
    try {
      setResult(await preview.mutateAsync({ mode: draft.mode, options: built.options }))
    } catch {
      setError('Não deu para calcular agora. Tente de novo.')
    }
  }

  async function onApply() {
    const built = adjustOptions(draft, contest.exam_date)
    if ('error' in built) return
    try {
      const applied = await apply.mutateAsync({ mode: draft.mode, options: built.options })
      toast.show(`${changesText(applied.changes.length, true)}. Se precisar, dá para desfazer.`)
      onClose()
    } catch {
      setError('Não deu para aplicar agora. Tente de novo.')
    }
  }

  function addDay() {
    if (!skipDay) return
    const dates = addSkipDate(draft.dates, skipDay)
    change({ dates })
    setSkipDay(nextSkipSuggestion(dates, today))
  }

  return (
    <Dialog title="Reajustar cronograma" onClose={onClose} size="lg">
      <form onSubmit={onPreview} noValidate className="flex flex-col gap-5">
        <fieldset>
          <legend className="text-sm font-medium">Como reajustar?</legend>
          <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
            {MODES.map((mode) => (
              <label
                key={mode}
                className={`flex cursor-pointer flex-col gap-1 rounded-xl border p-3 text-sm ${
                  draft.mode === mode
                    ? 'border-orchid bg-lavender-mist'
                    : 'border-line hover:bg-porcelain'
                }`}
              >
                <span className="flex items-center gap-2 font-medium">
                  <input
                    type="radio"
                    name={`${id}-mode`}
                    value={mode}
                    checked={draft.mode === mode}
                    onChange={() => change({ mode })}
                    className="accent-orchid"
                  />
                  {MODE_LABELS[mode]}
                </span>
                <span className="text-xs text-muted">{MODE_HINTS[mode]}</span>
              </label>
            ))}
          </div>
        </fieldset>

        {draft.mode === 'empurrar' && (
          <div className="flex flex-wrap gap-3">
            <Field id={`${id}-from`} label="A partir de">
              <input
                id={`${id}-from`}
                type="date"
                value={draft.from}
                onChange={(e) => change({ from: e.target.value })}
                className={input}
              />
            </Field>
            <Field id={`${id}-days`} label="Quantos dias">
              <input
                id={`${id}-days`}
                type="number"
                inputMode="numeric"
                min={1}
                max={365}
                value={draft.days}
                onChange={(e) => change({ days: e.target.value })}
                className={`${input} w-28`}
              />
            </Field>
          </div>
        )}

        {draft.mode === 'redistribuir' && (
          <div className="flex flex-col gap-2">
            <Field id={`${id}-from`} label="A partir de">
              <input
                id={`${id}-from`}
                type="date"
                value={draft.from}
                min={today}
                onChange={(e) => change({ from: e.target.value })}
                className={`${input} self-start`}
              />
            </Field>
            <p className="text-sm text-muted">
              {contest.exam_date
                ? `Até ${dayText(addDays(contest.exam_date, -1))}, véspera da prova (${shortDate(contest.exam_date)}).`
                : 'Adicione a data da prova no concurso para redistribuir.'}
            </p>
          </div>
        )}

        {draft.mode === 'pular' && (
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-end gap-2">
              <Field id={`${id}-skip`} label="Dia para pular">
                <input
                  id={`${id}-skip`}
                  type="date"
                  value={skipDay}
                  onChange={(e) => setSkipDay(e.target.value)}
                  className={input}
                />
              </Field>
              <button
                type="button"
                onClick={addDay}
                className="min-h-11 rounded-xl border border-line px-4 text-sm font-medium text-plum hover:bg-lavender-mist"
              >
                Adicionar dia
              </button>
            </div>
            {draft.dates.length > 0 && (
              <ul aria-label="Dias para pular" className="flex flex-wrap gap-2">
                {draft.dates.map((d) => (
                  <li
                    key={d}
                    className="flex items-center gap-1 rounded-full border border-line py-0.5 pr-1 pl-3 text-sm"
                  >
                    {dayText(d)}
                    <button
                      type="button"
                      onClick={() => change({ dates: draft.dates.filter((x) => x !== d) })}
                      aria-label={`Tirar ${dayText(d)}`}
                      className="flex size-8 items-center justify-center rounded-full text-muted hover:bg-porcelain hover:text-plum"
                    >
                      <X size={14} strokeWidth={1.8} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {error && (
          <p role="alert" className="text-sm text-plum">
            {error}
          </p>
        )}

        <div aria-live="polite">{result && <Preview result={result} />}</div>

        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" onClick={onClose} className="min-h-11 rounded-xl px-4 text-sm">
            Cancelar
          </button>
          {result ? (
            <button
              type="button"
              onClick={() => void onApply()}
              disabled={apply.isPending || result.changes.length === 0}
              className="min-h-11 rounded-xl bg-plum px-5 text-sm font-medium text-on-accent hover:bg-deep-aubergine disabled:opacity-60"
            >
              {apply.isPending ? 'Aplicando…' : 'Aplicar'}
            </button>
          ) : (
            <button
              type="submit"
              disabled={preview.isPending}
              className="min-h-11 rounded-xl bg-plum px-5 text-sm font-medium text-on-accent hover:bg-deep-aubergine disabled:opacity-60"
            >
              {preview.isPending ? 'Calculando…' : 'Ver prévia'}
            </button>
          )}
        </div>
      </form>
    </Dialog>
  )
}

function Field({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-xs text-muted">
        {label}
      </label>
      {children}
    </div>
  )
}

function Preview({ result }: { result: ScheduleResult }) {
  const groups = changesByDay(result.changes)
  return (
    <section aria-label="Prévia do reajuste" className="rounded-xl bg-porcelain p-4">
      <h3 className="font-medium">{changesText(result.changes.length)}</h3>
      {result.changes.length > 0 && (
        <p className="text-xs text-muted">Nada foi alterado ainda. Confira e toque em Aplicar.</p>
      )}
      {groups.length > 0 && (
        <ol className="mt-3 flex max-h-72 flex-col gap-3 overflow-y-auto">
          {groups.map((g) => (
            <li key={g.day}>
              <p className="text-xs font-medium tracking-wide text-plum uppercase">
                {dayText(g.day)}
              </p>
              <ul className="mt-1 flex flex-col gap-1">
                {g.changes.map((c) => (
                  <li
                    key={`${c.topic_id}-${c.item_id ?? 'novo'}-${c.title}`}
                    className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm"
                  >
                    <span className="min-w-0 break-words">{c.title}</span>
                    <span className="text-xs whitespace-nowrap text-muted">
                      {c.from ? `antes ${dayText(c.from)}` : 'novo na agenda'}
                    </span>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      )}
      {result.unplaced.length > 0 && (
        <p className="mt-3 rounded-lg bg-butter/60 px-3 py-2 text-sm">
          {result.unplaced.length === 1
            ? 'Não coube até a prova: '
            : `${result.unplaced.length} tópicos não couberam até a prova: `}
          {result.unplaced.join(', ')}. Dá para aumentar as horas no Plano de estudo.
        </p>
      )}
    </section>
  )
}
