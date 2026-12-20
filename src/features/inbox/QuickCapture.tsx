import { Bell, Plus, Repeat2, Tag, X } from 'lucide-react'
import { type FormEvent, type KeyboardEvent, useEffect, useId, useRef, useState } from 'react'
import { todayISO } from '../../lib/dates'
import type { ItemArea } from '../../lib/db'
import { AREA_LABELS, AREAS } from '../items/areas'
import { RepeatPicker } from '../items/RepeatPicker'
import { useCreateInboxEntry } from './hooks'
import { isCaptureShortcut } from './shortcut'

type Draft = {
  content: string
  area: ItemArea | null
  rrule: string | null
  /** Valor do campo datetime-local (horário do aparelho). */
  remindAt: string
}

const EMPTY: Draft = { content: '', area: null, rrule: null, remindAt: '' }

type Extra = 'area' | 'reminder' | 'repeat'

/** Botão + fixo em todas as telas e o painel de captura rápida. */
export function QuickCapture() {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState<Draft>(EMPTY)
  const [extras, setExtras] = useState<Set<Extra>>(new Set())
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const create = useCreateInboxEntry()
  const buttonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    function onKey(e: globalThis.KeyboardEvent) {
      if (!open && isCaptureShortcut(e)) {
        e.preventDefault()
        setOpen(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 3000)
    return () => clearTimeout(t)
  }, [toast])

  function close() {
    setOpen(false)
    setError(null)
    buttonRef.current?.focus()
  }

  function discard() {
    setDraft(EMPTY)
    setExtras(new Set())
    close()
  }

  function save() {
    const content = draft.content.trim()
    if (!content) {
      setError('Escreva alguma coisa para anotar.')
      return
    }
    const saved = draft
    create.mutate(
      {
        content,
        area: saved.area,
        rrule: saved.rrule,
        remind_at: saved.remindAt ? new Date(saved.remindAt).toISOString() : null,
      },
      {
        onError: () => {
          // Devolve o texto para não perder nada.
          setDraft(saved)
          setError('Não deu para salvar agora. Confira sua conexão e tente de novo.')
          setOpen(true)
        },
      },
    )
    setDraft(EMPTY)
    setExtras(new Set())
    setError(null)
    setOpen(false)
    setToast('Anotado na caixa de entrada.')
    buttonRef.current?.focus()
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Anotar rapidinho"
        title="Anotar rapidinho (N)"
        aria-haspopup="dialog"
        className="fixed right-5 bottom-[calc(76px+env(safe-area-inset-bottom)+16px)] z-20 flex size-14 items-center justify-center rounded-full bg-plum text-white shadow-[0_6px_20px_rgba(56,44,64,0.25)] transition-colors hover:bg-deep-aubergine md:right-8 md:bottom-8"
      >
        <Plus size={26} strokeWidth={2} aria-hidden="true" />
      </button>

      {open && (
        <CapturePanel
          draft={draft}
          setDraft={setDraft}
          extras={extras}
          toggleExtra={(x) =>
            setExtras((s) => {
              const next = new Set(s)
              if (next.has(x)) next.delete(x)
              else next.add(x)
              return next
            })
          }
          error={error}
          onSave={save}
          onClose={close}
          onDiscard={discard}
        />
      )}

      <div
        role="status"
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-[calc(76px+env(safe-area-inset-bottom)+88px)] z-30 flex justify-center px-5 md:bottom-28"
      >
        {toast && (
          <span className="rounded-xl bg-deep-aubergine px-4 py-2.5 text-sm text-white shadow-lg">
            {toast}
          </span>
        )}
      </div>
    </>
  )
}

type PanelProps = {
  draft: Draft
  setDraft: (fn: (d: Draft) => Draft) => void
  extras: Set<Extra>
  toggleExtra: (x: Extra) => void
  error: string | null
  onSave: () => void
  onClose: () => void
  onDiscard: () => void
}

function CapturePanel({
  draft,
  setDraft,
  extras,
  toggleExtra,
  error,
  onSave,
  onClose,
  onDiscard,
}: PanelProps) {
  const titleId = useId()
  const textRef = useRef<HTMLTextAreaElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    textRef.current?.focus()
  }, [])

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    onSave()
  }

  function onPanelKey(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === 'Escape') {
      e.stopPropagation()
      onClose()
      return
    }
    // Mantém o foco dentro do painel.
    if (e.key === 'Tab' && panelRef.current) {
      const focusable = panelRef.current.querySelectorAll<HTMLElement>(
        'button, textarea, input, select, [tabindex]:not([tabindex="-1"])',
      )
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first.focus()
      }
    }
  }

  function onTextKey(e: KeyboardEvent<HTMLTextAreaElement>) {
    // Enter salva; Shift+Enter quebra a linha.
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      onSave()
    }
  }

  const startDate = draft.remindAt ? draft.remindAt.slice(0, 10) : todayISO()
  const chip = (x: Extra, on: boolean) =>
    `inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3 text-sm ${
      extras.has(x) || on
        ? 'border-soft-lilac bg-lavender-mist text-plum'
        : 'border-line text-muted hover:bg-porcelain bg-white'
    }`

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center md:items-center">
      <div className="absolute inset-0 bg-deep-aubergine/30" onClick={onClose} aria-hidden="true" />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onKeyDown={onPanelKey}
        className="relative max-h-[90dvh] w-full overflow-y-auto rounded-t-[22px] bg-white pb-safe shadow-xl md:max-w-lg md:rounded-[22px] md:pb-0"
      >
        <form onSubmit={onSubmit} className="flex flex-col gap-4 p-5">
          <div className="flex items-center justify-between">
            <h2 id={titleId} className="font-display text-lg font-semibold">
              Anotar rapidinho
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar"
              className="rounded-lg p-2 text-muted hover:bg-porcelain"
            >
              <X size={20} strokeWidth={1.6} />
            </button>
          </div>

          <label htmlFor={`${titleId}-text`} className="sr-only">
            O que você quer lembrar?
          </label>
          <textarea
            id={`${titleId}-text`}
            ref={textRef}
            rows={3}
            maxLength={2000}
            value={draft.content}
            onChange={(e) => setDraft((d) => ({ ...d, content: e.target.value }))}
            onKeyDown={onTextKey}
            placeholder="O que você quer lembrar?"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${titleId}-error` : undefined}
            className="w-full resize-none rounded-xl border border-line px-3 py-2.5 text-[16px] placeholder:text-muted/80"
          />

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => toggleExtra('area')}
              aria-expanded={extras.has('area')}
              className={chip('area', draft.area !== null)}
            >
              <Tag size={16} strokeWidth={1.6} aria-hidden="true" />
              {draft.area ? AREA_LABELS[draft.area] : 'Área'}
            </button>
            <button
              type="button"
              onClick={() => toggleExtra('reminder')}
              aria-expanded={extras.has('reminder')}
              className={chip('reminder', draft.remindAt !== '')}
            >
              <Bell size={16} strokeWidth={1.6} aria-hidden="true" />
              Lembrete
            </button>
            <button
              type="button"
              onClick={() => toggleExtra('repeat')}
              aria-expanded={extras.has('repeat')}
              className={chip('repeat', draft.rrule !== null)}
            >
              <Repeat2 size={16} strokeWidth={1.6} aria-hidden="true" />
              Repetir
            </button>
          </div>

          {extras.has('area') && (
            <div role="radiogroup" aria-label="Área" className="flex flex-wrap gap-2">
              {AREAS.filter((a) => a !== 'geral').map((a) => {
                const on = draft.area === a
                return (
                  <button
                    key={a}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => setDraft((d) => ({ ...d, area: on ? null : a }))}
                    className={`min-h-9 rounded-full px-3 text-sm ${
                      on
                        ? 'bg-plum text-white'
                        : 'bg-porcelain text-deep-aubergine hover:bg-lavender-mist'
                    }`}
                  >
                    {AREA_LABELS[a]}
                  </button>
                )
              })}
            </div>
          )}

          {extras.has('reminder') && (
            <div className="flex flex-col gap-1.5">
              <label htmlFor={`${titleId}-remind`} className="text-sm text-muted">
                Me lembrar em
              </label>
              <input
                id={`${titleId}-remind`}
                type="datetime-local"
                value={draft.remindAt}
                onChange={(e) => setDraft((d) => ({ ...d, remindAt: e.target.value }))}
                className="min-h-11 rounded-xl border border-line px-3"
              />
            </div>
          )}

          {extras.has('repeat') && (
            <div className="flex flex-col gap-1.5">
              <label htmlFor={`${titleId}-repeat`} className="text-sm text-muted">
                Repetir
              </label>
              <RepeatPicker
                id={`${titleId}-repeat`}
                value={draft.rrule}
                onChange={(rrule) => setDraft((d) => ({ ...d, rrule }))}
                startDate={startDate}
              />
            </div>
          )}

          {error && (
            <p id={`${titleId}-error`} role="alert" className="text-sm text-plum">
              {error}
            </p>
          )}

          <div className="flex items-center justify-between gap-3 pt-1">
            {draft.content ? (
              <button
                type="button"
                onClick={onDiscard}
                className="min-h-11 px-2 text-sm text-muted hover:text-deep-aubergine"
              >
                Descartar
              </button>
            ) : (
              <span className="hidden text-xs text-muted md:inline">
                Enter salva · Shift+Enter quebra a linha
              </span>
            )}
            <button
              type="submit"
              className="ml-auto min-h-11 rounded-xl bg-plum px-6 font-medium text-white hover:bg-deep-aubergine"
            >
              Salvar
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
