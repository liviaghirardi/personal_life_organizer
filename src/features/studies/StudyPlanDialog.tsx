import { X } from 'lucide-react'
import { type FormEvent, useId, useState } from 'react'
import { Dialog } from '../../ui/Dialog'
import { useToast } from '../../ui/useToast'
import type { ContestDetail } from './api'
import { useDeleteDayOff, useUpdateContest } from './hooks'
import {
  DAY_MINUTE_OPTIONS,
  dayText,
  durationText,
  PLAN_DAYS,
  planSummary,
  TOPIC_MINUTE_OPTIONS,
} from './schedule'

const select = 'min-h-11 w-full rounded-xl border border-line bg-surface px-3 text-sm'

/** Horas de estudo em cada dia da semana e tempo de cada tópico. */
export function StudyPlanDialog({
  contest,
  onClose,
}: {
  contest: ContestDetail
  onClose: () => void
}) {
  const id = useId()
  const [minutes, setMinutes] = useState<number[]>(() => [...contest.study_minutes])
  const [topicMinutes, setTopicMinutes] = useState(contest.topic_minutes)
  const update = useUpdateContest()
  const removeDayOff = useDeleteDayOff()
  const toast = useToast()

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    try {
      await update.mutateAsync({
        id: contest.id,
        changes: { study_minutes: minutes, topic_minutes: topicMinutes },
      })
      toast.show('Plano salvo. Para levar à agenda, use “Reajustar cronograma”.')
      onClose()
    } catch {
      toast.show('Não deu para salvar agora. Tente de novo.')
    }
  }

  return (
    <Dialog title="Plano de estudo" onClose={onClose}>
      <form onSubmit={onSubmit} className="flex flex-col gap-5">
        <fieldset>
          <legend className="text-sm font-medium">Horas de estudo em cada dia</legend>
          <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-2 sm:grid-cols-4">
            {PLAN_DAYS.map((day, i) => (
              <div key={day.short} className="flex flex-col gap-1">
                <label htmlFor={`${id}-d${i}`} className="text-xs text-muted">
                  {day.long}
                </label>
                <select
                  id={`${id}-d${i}`}
                  value={minutes[i]}
                  onChange={(e) =>
                    setMinutes((m) => m.map((v, j) => (j === i ? Number(e.target.value) : v)))
                  }
                  className={select}
                >
                  {DAY_MINUTE_OPTIONS.map((m) => (
                    <option key={m} value={m}>
                      {m === 0 ? 'Folga' : durationText(m)}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        </fieldset>

        <div className="flex flex-col gap-1">
          <label htmlFor={`${id}-topic`} className="text-sm font-medium">
            Tempo para estudar um tópico
          </label>
          <select
            id={`${id}-topic`}
            value={topicMinutes}
            onChange={(e) => setTopicMinutes(Number(e.target.value))}
            className={`${select} sm:max-w-48`}
          >
            {TOPIC_MINUTE_OPTIONS.map((m) => (
              <option key={m} value={m}>
                {durationText(m)}
              </option>
            ))}
          </select>
        </div>

        <p className="rounded-xl bg-porcelain px-4 py-3 text-sm" aria-live="polite">
          {planSummary(minutes, topicMinutes)}
        </p>

        {contest.contest_days_off.length > 0 && (
          <div>
            <h3 className="text-sm font-medium">Dias sem estudo</h3>
            <ul className="mt-2 flex flex-wrap gap-2">
              {contest.contest_days_off.map((d) => (
                <li
                  key={d.id}
                  className="flex items-center gap-1 rounded-full border border-line py-0.5 pr-1 pl-3 text-sm"
                >
                  {dayText(d.day)}
                  <button
                    type="button"
                    onClick={() =>
                      removeDayOff.mutate(d.id, {
                        onError: () => toast.show('Não deu para tirar agora. Tente de novo.'),
                      })
                    }
                    aria-label={`Voltar a estudar em ${dayText(d.day)}`}
                    className="flex size-8 items-center justify-center rounded-full text-muted hover:bg-porcelain hover:text-plum"
                  >
                    <X size={14} strokeWidth={1.8} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="min-h-11 rounded-xl px-4 text-sm">
            Cancelar
          </button>
          <button
            type="submit"
            disabled={update.isPending}
            className="min-h-11 rounded-xl bg-plum px-5 text-sm font-medium text-on-accent hover:bg-deep-aubergine disabled:opacity-60"
          >
            Salvar plano
          </button>
        </div>
      </form>
    </Dialog>
  )
}
