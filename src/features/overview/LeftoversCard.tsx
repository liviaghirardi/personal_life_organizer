import { Check } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { ISODate } from '../../lib/dates'
import type { Item } from '../../lib/db'
import { celebrate } from '../../ui/celebrate'
import { useToast } from '../../ui/useToast'
import { useCompletions, useToggleCompletion, useUpdateItem } from '../items/hooks'
import { useItemEditor } from '../items/itemEditorContext'
import { findLeftovers, fromWhen, leftoverCandidates, leftoverRange } from './leftovers'

const SHOWN = 4
const ERROR = 'Não deu para salvar agora. Tente de novo.'

/** "Ficou para hoje?": oferece reagendar com gentileza o que não foi feito. */
export function Leftovers({ items, today }: { items: Item[]; today: ISODate }) {
  const candidates = useMemo(() => leftoverCandidates(items, today), [items, today])
  if (candidates.length === 0) return null
  return <LeftoversBlock items={items} candidates={candidates} today={today} />
}

function LeftoversBlock({
  items,
  candidates,
  today,
}: {
  items: Item[]
  candidates: Item[]
  today: ISODate
}) {
  const range = useMemo(() => leftoverRange(candidates, today), [candidates, today])
  const completions = useCompletions(range)
  const update = useUpdateItem()
  const toast = useToast()
  const [showAll, setShowAll] = useState(false)

  const leftovers = useMemo(
    () => (completions.data ? findLeftovers(items, completions.data, today) : []),
    [items, completions.data, today],
  )
  if (leftovers.length === 0) return null
  const shown = showAll ? leftovers : leftovers.slice(0, SHOWN)

  async function allToday() {
    try {
      await Promise.all(
        leftovers.map((i) => update.mutateAsync({ id: i.id, changes: { date: today } })),
      )
      toast.show(leftovers.length === 1 ? 'Ficou para hoje.' : 'Tudo ficou para hoje.')
    } catch {
      toast.show(ERROR)
    }
  }

  return (
    <section
      aria-labelledby="ficou-para-hoje"
      className="rounded-card border border-butter bg-butter-wash p-5 md:px-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="ficou-para-hoje" className="font-display text-[15px] font-semibold">
            Ficou para hoje?
          </h2>
          <p className="mt-1 text-[13px] text-ink-soft">
            Tudo bem, amanhã é uma nova oportunidade. Escolha o que faz sentido.
          </p>
        </div>
        {leftovers.length > 1 && (
          <button
            type="button"
            onClick={allToday}
            className="min-h-11 rounded-[10px] bg-deep-aubergine px-4 text-[13px] font-medium text-on-accent hover:bg-plum md:min-h-10"
          >
            Fazer tudo hoje
          </button>
        )}
      </div>

      <ul className="mt-3">
        {shown.map((item) => (
          <LeftoverRow key={item.id} item={item} today={today} />
        ))}
      </ul>

      {leftovers.length > SHOWN && (
        <button
          type="button"
          onClick={() => setShowAll((v) => !v)}
          aria-expanded={showAll}
          className="mt-2 min-h-11 text-[13px] font-medium text-plum underline-offset-4 hover:underline"
        >
          {showAll ? 'Mostrar menos' : `Mostrar todas (${leftovers.length})`}
        </button>
      )}
    </section>
  )
}

function LeftoverRow({ item, today }: { item: Item; today: ISODate }) {
  const update = useUpdateItem()
  const toggle = useToggleCompletion()
  const openEditor = useItemEditor()
  const toast = useToast()
  const when = fromWhen(item.date!, today)

  function change(changes: Partial<Item>, message: string) {
    update.mutate(
      { id: item.id, changes },
      { onSuccess: () => toast.show(message), onError: () => toast.show(ERROR) },
    )
  }

  const action =
    'min-h-10 rounded-[10px] border border-butter-edge bg-surface px-3 text-[13px] font-medium hover:bg-porcelain'

  return (
    <li className="flex flex-col gap-2 border-t border-butter/70 py-3 md:flex-row md:items-center md:gap-4">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <button
          type="button"
          role="checkbox"
          aria-checked={false}
          aria-label={`${item.title}: já fiz`}
          title="Já fiz"
          onClick={(e) => {
            celebrate(e.currentTarget)
            toggle.mutate(
              { itemId: item.id, occurrenceDate: item.date!, done: true },
              {
                onSuccess: () => toast.show('Boa! Marcado como feito.'),
                onError: () => toast.show(ERROR),
              },
            )
          }}
          className="group flex size-6 shrink-0 items-center justify-center rounded-full border-[1.5px] border-orchid bg-surface hover:bg-lavender-mist"
        >
          <Check
            size={13}
            strokeWidth={2.5}
            aria-hidden="true"
            className="text-orchid opacity-0 group-hover:opacity-100"
          />
        </button>
        <button
          type="button"
          onClick={() => openEditor({ item })}
          className="min-w-0 truncate text-left text-sm underline-offset-4 hover:underline"
        >
          {item.title}
        </button>
        <span className="shrink-0 rounded-full bg-butter px-2 py-0.5 text-[11.5px]">
          <span className="sr-only">era para </span>
          {when}
        </span>
      </div>
      <div
        className="flex flex-wrap gap-2 pl-9 md:pl-0"
        role="group"
        aria-label={`O que fazer com ${item.title}`}
      >
        <button
          type="button"
          onClick={() => change({ date: today }, 'Ficou para hoje.')}
          className={action}
        >
          Fazer hoje
        </button>
        <button type="button" onClick={() => openEditor({ item })} className={action}>
          Reagendar
        </button>
        <button
          type="button"
          onClick={() =>
            change(
              { date: null, start_time: null, end_time: null, reminder_minutes: null },
              'Foi para a semana, sem dia marcado.',
            )
          }
          className={action}
        >
          Para a semana
        </button>
        <button
          type="button"
          onClick={() => change({ archived_at: new Date().toISOString() }, 'Arquivado. Sem culpa.')}
          className="min-h-10 rounded-[10px] px-3 text-[13px] text-muted hover:bg-surface"
        >
          Arquivar
        </button>
      </div>
    </li>
  )
}
