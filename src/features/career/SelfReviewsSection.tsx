import { Pencil, Plus } from 'lucide-react'
import { useState } from 'react'
import type { ISODate } from '../../lib/dates'
import type { SelfReview } from '../../lib/db'
import { useToast } from '../../ui/useToast'
import { monthTitle, shortDate } from './feedbacks'
import {
  useDisableReviewReminder,
  useEnableReviewReminder,
  useReviewReminder,
  useSelfReviews,
} from './hooks'
import { SelfReviewForm } from './SelfReviewForm'
import { monthEnd, openMonths, REVIEW_FIELDS, sortReviews } from './selfReviews'

/** Autoavaliação mensal: histórico por mês e o lembrete do último dia. */
export function SelfReviewsSection({ today }: { today: ISODate }) {
  const reviews = useSelfReviews()
  const [dialog, setDialog] = useState<{ review?: SelfReview } | null>(null)
  const list = sortReviews(reviews.data ?? [])

  return (
    <section
      aria-labelledby="autoavaliacao-titulo"
      className="rounded-card border border-line bg-surface p-5"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 id="autoavaliacao-titulo" className="font-display text-base font-semibold">
          Autoavaliação mensal
        </h2>
        {list.length > 0 && openMonths(list, today).length > 0 && (
          <button
            type="button"
            onClick={() => setDialog({})}
            className="flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm text-plum hover:bg-porcelain"
          >
            <Plus size={16} strokeWidth={2} aria-hidden="true" />
            Fazer autoavaliação
          </button>
        )}
      </div>

      <ReminderToggle today={today} />

      {reviews.isError ? (
        <div className="mt-3 text-sm">
          <p>Não deu para carregar suas autoavaliações agora.</p>
          <button
            type="button"
            onClick={() => void reviews.refetch()}
            className="mt-3 min-h-11 rounded-xl border border-line px-4 hover:border-soft-lilac"
          >
            Tentar de novo
          </button>
        </div>
      ) : reviews.isPending ? (
        <p className="mt-3 text-muted">Carregando…</p>
      ) : list.length === 0 ? (
        <div className="mt-3 text-sm text-muted">
          <p>
            Uma vez por mês, olhe para trás com calma: no que você foi bem, o que quer melhorar e
            uma meta para o próximo mês.
          </p>
          <button
            type="button"
            onClick={() => setDialog({})}
            className="mt-3 min-h-11 rounded-xl border border-line px-4 text-plum hover:border-soft-lilac"
          >
            Fazer a primeira
          </button>
        </div>
      ) : (
        <ul className="mt-2">
          {list.map((r) => (
            <li
              key={r.id}
              aria-labelledby={`av-${r.id}`}
              className="border-b border-line-soft py-3 last:border-b-0"
            >
              <div className="flex items-center justify-between gap-3">
                <h3 id={`av-${r.id}`} className="font-medium first-letter:uppercase">
                  {monthTitle(r.month)}
                </h3>
                <button
                  type="button"
                  onClick={() => setDialog({ review: r })}
                  aria-label={`Editar autoavaliação de ${monthTitle(r.month)}`}
                  className="flex size-11 shrink-0 items-center justify-center rounded-xl text-muted hover:bg-porcelain"
                >
                  <Pencil size={16} strokeWidth={1.6} aria-hidden="true" />
                </button>
              </div>
              <dl className="grid grid-cols-1 gap-3 md:grid-cols-3">
                {REVIEW_FIELDS.filter((f) => r[f.key]).map((f) => (
                  <div key={f.key} className="min-w-0">
                    <dt className="text-sm text-muted">{f.label}</dt>
                    <dd className="mt-0.5 break-words whitespace-pre-line">{r[f.key]}</dd>
                  </div>
                ))}
              </dl>
            </li>
          ))}
        </ul>
      )}

      {dialog && (
        <SelfReviewForm
          review={dialog.review}
          reviews={list}
          today={today}
          onClose={() => setDialog(null)}
        />
      )}
    </section>
  )
}

function ReminderToggle({ today }: { today: ISODate }) {
  const reminder = useReviewReminder()
  const enable = useEnableReviewReminder()
  const disable = useDisableReviewReminder()
  const toast = useToast()
  // Sem saber o estado atual, não oferece a troca.
  if (reminder.data === undefined) return null
  const current = reminder.data
  const first = monthEnd(today)

  async function toggle() {
    try {
      if (current) {
        await disable.mutateAsync(current.item_id)
        toast.show('Lembrete desligado.')
      } else {
        await enable.mutateAsync(first)
        toast.show(`Lembrete na agenda, todo último dia do mês. O deste mês é ${shortDate(first)}.`)
      }
    } catch {
      toast.show('Não deu para mudar o lembrete agora. Tente de novo.')
    }
  }

  return (
    <label className="mt-1 flex min-h-11 w-fit cursor-pointer items-center gap-2.5 text-sm">
      <input
        type="checkbox"
        checked={current !== null}
        disabled={enable.isPending || disable.isPending}
        onChange={() => void toggle()}
        className="size-5 accent-plum"
      />
      Lembrar na agenda no último dia do mês
    </label>
  )
}
