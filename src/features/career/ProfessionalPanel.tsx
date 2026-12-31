import { MessageSquareQuote, Pencil, Plus } from 'lucide-react'
import { useState } from 'react'
import { todayISO } from '../../lib/dates'
import type { CareerFeedback } from '../../lib/db'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { CoursesSection } from './CoursesSection'
import { FeedbackForm } from './FeedbackForm'
import { authorSuggestions, groupByMonth, shortDate } from './feedbacks'
import { useFeedbacks } from './hooks'
import { SelfReviewsSection } from './SelfReviewsSection'

/** Aba Profissional de Estudos e carreira. */
export function ProfessionalPanel() {
  const [today] = useState(() => todayISO())
  return (
    <div className="flex flex-col gap-5">
      <SelfReviewsSection today={today} />
      <CoursesSection today={today} />
      <FeedbacksSection today={today} />
    </div>
  )
}

type Dialog = { feedback?: CareerFeedback }

function FeedbacksSection({ today }: { today: string }) {
  const feedbacks = useFeedbacks()
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const list = feedbacks.data ?? []
  const months = groupByMonth(list)
  const onNew = () => setDialog({})

  return (
    <Card aria-labelledby="feedbacks-titulo" as="section">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 id="feedbacks-titulo" className="font-display text-base font-semibold">
            Feedbacks
          </h2>
          {list.length > 0 && (
            <p className="text-sm text-muted">
              {list.length === 1 ? '1 registrado' : `${list.length} registrados`}
            </p>
          )}
        </div>
        {list.length > 0 && (
          <button
            type="button"
            onClick={onNew}
            className="flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm text-plum hover:bg-porcelain"
          >
            <Plus size={16} strokeWidth={2} aria-hidden="true" />
            Registrar feedback
          </button>
        )}
      </div>

      {feedbacks.isError ? (
        <div className="mt-3 text-sm">
          <p>Não deu para carregar seus feedbacks agora.</p>
          <Button onClick={() => void feedbacks.refetch()} variant="secondary" className="mt-3">
            Tentar de novo
          </Button>
        </div>
      ) : feedbacks.isPending ? (
        <p className="mt-3 text-muted">Carregando…</p>
      ) : list.length === 0 ? (
        <div className="mt-3 text-sm text-muted">
          <p>
            Guarde o que gestores, colegas e clientes disseram sobre seu trabalho. Ajuda na
            autoavaliação, na conversa de promoção e quando bate a dúvida.
          </p>
          <Button onClick={onNew} variant="secondary" className="mt-3 text-plum">
            Registrar o primeiro
          </Button>
        </div>
      ) : (
        <div className="mt-3 flex flex-col gap-4">
          {months.map((m) => (
            <div key={m.key} role="group" aria-labelledby={`fb-${m.key}`}>
              <h3
                id={`fb-${m.key}`}
                className="text-sm font-medium text-muted first-letter:uppercase"
              >
                {m.title}
              </h3>
              <ul className="mt-1">
                {m.feedbacks.map((f) => (
                  <li
                    key={f.id}
                    aria-label={`${f.author}, ${shortDate(f.received_on)}`}
                    className="flex gap-3 border-b border-line-soft py-3 last:border-b-0"
                  >
                    <MessageSquareQuote
                      size={18}
                      strokeWidth={1.6}
                      aria-hidden="true"
                      className="mt-0.5 shrink-0 text-orchid"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm">
                        <span className="font-medium">{f.author}</span>
                        <span className="text-muted"> · {shortDate(f.received_on)}</span>
                      </p>
                      <p className="mt-1 break-words whitespace-pre-line">{f.content}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDialog({ feedback: f })}
                      aria-label={`Editar feedback de ${f.author} (${shortDate(f.received_on)})`}
                      className="flex size-11 shrink-0 items-center justify-center rounded-xl text-muted hover:bg-porcelain"
                    >
                      <Pencil size={16} strokeWidth={1.6} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}

      {dialog && (
        <FeedbackForm
          feedback={dialog.feedback}
          authors={authorSuggestions(list)}
          today={today}
          onClose={() => setDialog(null)}
        />
      )}
    </Card>
  )
}
