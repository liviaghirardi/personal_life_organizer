import { Bell, Inbox, Repeat2, Tag, Trash2 } from 'lucide-react'
import { type FormEvent, useId, useState } from 'react'
import type { InboxEntry } from '../../lib/db'
import { useToast } from '../../ui/useToast'
import { AREA_LABELS } from '../items/areas'
import {
  draftFromInboxEntry,
  draftToItemFields,
  fieldId,
  type ItemDraft,
  type ItemDraftErrors,
  KIND_LABELS,
  validateItemDraft,
} from '../items/itemDraft'
import { ItemFields } from '../items/ItemFields'
import { describeRepeat, parseRRule } from '../items/recurrence'
import { useDeleteInboxEntry, useInbox, useOrganizeInboxEntry } from './hooks'

const dateTime = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
})

function capturedAt(iso: string, now = new Date()) {
  const d = new Date(iso)
  const time = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  if (d.toDateString() === now.toDateString()) return `Anotado hoje às ${time}`
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  if (d.toDateString() === yesterday.toDateString()) return `Anotado ontem às ${time}`
  return `Anotado em ${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}`
}

export function InboxPage() {
  const { data, isPending, isError, refetch } = useInbox()

  return (
    <section>
      <h1 className="font-display text-2xl font-semibold md:text-3xl">Caixa de entrada</h1>
      <p className="mt-1 text-muted">O que você anotou e ainda não organizou.</p>

      <div className="mt-6">
        {isPending ? (
          <p className="text-muted" role="status">
            Carregando suas capturas…
          </p>
        ) : isError ? (
          <div className="rounded-card border border-line bg-surface p-6">
            <p>Não deu para carregar a caixa de entrada agora.</p>
            <button
              type="button"
              onClick={() => void refetch()}
              className="mt-3 min-h-11 font-medium text-plum underline-offset-4 hover:underline"
            >
              Tentar de novo
            </button>
          </div>
        ) : data.length === 0 ? (
          <EmptyInbox />
        ) : (
          <ul className="flex flex-col gap-3">
            {data.map((entry) => (
              <InboxCard key={entry.id} entry={entry} />
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}

function EmptyInbox() {
  return (
    <div className="flex flex-col items-center rounded-card border border-line bg-surface px-6 py-12 text-center">
      <span className="flex size-14 items-center justify-center rounded-full bg-lavender-mist text-plum">
        <Inbox size={26} strokeWidth={1.6} aria-hidden="true" />
      </span>
      <h2 className="mt-4 font-display text-lg font-semibold">Tudo organizado por aqui</h2>
      <p className="mt-1 max-w-sm text-muted">
        Quando algo surgir na cabeça, toque no + e anote. Depois é só voltar aqui e dar um lugar
        para cada coisa.
      </p>
    </div>
  )
}

function InboxCard({ entry }: { entry: InboxEntry }) {
  const [mode, setMode] = useState<'view' | 'organize' | 'confirm-delete'>('view')
  const remove = useDeleteInboxEntry()
  const toast = useToast()
  const repeat = parseRRule(entry.rrule)
  const optimistic = entry.id.startsWith('otimista-')

  function handleDelete() {
    remove.mutate(entry.id, {
      onError: () => toast.show('Não deu para excluir agora. Tente de novo.'),
    })
    toast.show('Captura excluída.')
  }

  return (
    <li className="rounded-card border border-line bg-surface p-4 md:p-5">
      <p className="break-words whitespace-pre-line">{entry.content}</p>

      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted">
        <span>{capturedAt(entry.created_at)}</span>
        {entry.area && (
          <span className="inline-flex items-center gap-1">
            <Tag size={14} strokeWidth={1.6} aria-hidden="true" />
            {AREA_LABELS[entry.area]}
          </span>
        )}
        {entry.remind_at && (
          <span className="inline-flex items-center gap-1">
            <Bell size={14} strokeWidth={1.6} aria-hidden="true" />
            {dateTime.format(new Date(entry.remind_at))}
          </span>
        )}
        {repeat && (
          <span className="inline-flex items-center gap-1">
            <Repeat2 size={14} strokeWidth={1.6} aria-hidden="true" />
            {describeRepeat(repeat)}
          </span>
        )}
      </div>

      {mode === 'view' && (
        <div className="mt-3 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMode('organize')}
            disabled={optimistic}
            className="min-h-11 rounded-xl bg-plum px-4 text-sm font-medium text-on-accent hover:bg-deep-aubergine disabled:opacity-50"
          >
            Organizar
          </button>
          <button
            type="button"
            onClick={() => setMode('confirm-delete')}
            disabled={optimistic}
            aria-label={`Excluir "${entry.content.slice(0, 40)}"`}
            className="ml-auto rounded-lg p-2.5 text-muted hover:bg-porcelain hover:text-deep-aubergine disabled:opacity-50"
          >
            <Trash2 size={18} strokeWidth={1.6} aria-hidden="true" />
          </button>
        </div>
      )}

      {mode === 'confirm-delete' && (
        <div
          role="group"
          aria-label="Confirmar exclusão"
          className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-porcelain p-3"
        >
          <span className="flex-1 text-sm">Excluir esta captura?</span>
          <button
            type="button"
            onClick={() => setMode('view')}
            className="min-h-11 rounded-xl px-3 text-sm"
          >
            Manter
          </button>
          <button
            type="button"
            onClick={handleDelete}
            className="min-h-11 rounded-xl border border-line bg-surface px-3 text-sm font-medium hover:bg-lavender-mist"
          >
            Excluir
          </button>
        </div>
      )}

      {mode === 'organize' && <OrganizeForm entry={entry} onCancel={() => setMode('view')} />}
    </li>
  )
}

function OrganizeForm({ entry, onCancel }: { entry: InboxEntry; onCancel: () => void }) {
  const id = useId()
  const [draft, setDraft] = useState<ItemDraft>(() => draftFromInboxEntry(entry))
  const [errors, setErrors] = useState<ItemDraftErrors>({})
  const [serverError, setServerError] = useState<string | null>(null)
  const organize = useOrganizeInboxEntry()
  const toast = useToast()
  const kindLabel = KIND_LABELS[draft.kind].toLowerCase()

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    const found = validateItemDraft(draft)
    setErrors(found)
    const first = Object.keys(found)[0] as keyof ItemDraftErrors | undefined
    if (first) {
      document.getElementById(fieldId(id, first))?.focus()
      return
    }
    setServerError(null)
    const f = draftToItemFields(draft)
    organize.mutate(
      {
        entryId: entry.id,
        values: {
          kind: f.kind ?? 'tarefa',
          title: f.title,
          area: f.area ?? 'geral',
          notes: f.notes ?? null,
          date: f.date ?? null,
          startTime: f.start_time ?? null,
          endTime: f.end_time ?? null,
          rrule: f.rrule ?? null,
          reminderMinutes: f.reminder_minutes ?? null,
        },
      },
      {
        onSuccess: () =>
          toast.show(
            draft.area === 'geral'
              ? `Virou ${kindLabel}.`
              : `Virou ${kindLabel} em ${AREA_LABELS[draft.area]}.`,
          ),
        onError: () =>
          setServerError('Não deu para organizar agora. Confira sua conexão e tente de novo.'),
      },
    )
  }

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      aria-label="Organizar captura"
      className="mt-4 flex flex-col gap-4 border-t border-line-soft pt-4"
    >
      <ItemFields
        id={id}
        draft={draft}
        errors={errors}
        onChange={(key, value) => setDraft((d) => ({ ...d, [key]: value }))}
      />

      {serverError && (
        <p role="alert" className="text-sm text-plum">
          {serverError}
        </p>
      )}

      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCancel} className="min-h-11 rounded-xl px-4 text-sm">
          Cancelar
        </button>
        <button
          type="submit"
          disabled={organize.isPending}
          className="min-h-11 rounded-xl bg-plum px-5 text-sm font-medium text-on-accent hover:bg-deep-aubergine disabled:opacity-60"
        >
          {organize.isPending ? 'Organizando…' : `Transformar em ${kindLabel}`}
        </button>
      </div>
    </form>
  )
}
