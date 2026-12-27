import type { JSONContent } from '@tiptap/core'
import { ArrowLeft, LockKeyhole, Star, Trash2 } from 'lucide-react'
import { lazy, Suspense, useCallback, useEffect, useId, useState } from 'react'
import { todayISO } from '../../lib/dates'
import type { JournalEntryChanges } from '../../lib/db'
import { useOnline } from '../../lib/offline/connection'
import { Dialog } from '../../ui/Dialog'
import { useToast } from '../../ui/useToast'
import { usePin } from '../pin/hooks'
import { parseTags, tagsError } from '../projects/projects'
import type { EditorChange } from '../studies/NotebookEditor'
import { type SaveStatus, useAutosave } from '../studies/useAutosave'
import { dayHeading, type Entry, entryTitle, normalizeTag, PROMPTS, timeLabel } from './diary'
import { useDeleteEntry, useEntry, useSaveEntry } from './hooks'
import { unsavedChanges } from './unsaved'

// O editor (Tiptap) é pesado: só carrega quando um registro é aberto.
const NotebookEditor = lazy(() =>
  import('../studies/NotebookEditor').then((m) => ({ default: m.NotebookEditor })),
)

const card = 'rounded-card border border-line bg-surface'

const STATUS_TEXT: Record<SaveStatus, string> = {
  idle: '',
  pending: 'Escrevendo…',
  saving: 'Salvando…',
  saved: 'Salvo',
  error: 'Ainda não salvo. Mantenha o app aberto: tentamos de novo quando a internet voltar.',
}

/** O registro aberto. Use com `key={id}`: o editor lê o documento só ao abrir. */
export function EntryPanel({ id, onClose }: { id: string; onClose: () => void }) {
  const entry = useEntry(id)
  const [opened, setOpened] = useState<Entry | null>(null)
  if (!opened && entry.data && entry.fetchStatus !== 'fetching') setOpened(entry.data)
  if (opened) return <EntryEditor entry={opened} onClose={onClose} />

  return (
    <div className={`${card} flex flex-col items-start gap-3 p-5`}>
      {entry.isError ? (
        <>
          <p>Não deu para abrir o registro agora.</p>
          <button
            type="button"
            onClick={() => void entry.refetch()}
            className="min-h-11 font-medium text-plum underline-offset-4 hover:underline"
          >
            Tentar de novo
          </button>
        </>
      ) : (
        <p className="text-muted" role="status">
          {entry.data === null ? 'Este registro não existe mais.' : 'Abrindo o registro…'}
        </p>
      )}
      <BackButton onClick={onClose} />
    </div>
  )
}

function BackButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-11 items-center gap-1.5 text-sm text-plum md:hidden"
    >
      <ArrowLeft size={16} strokeWidth={1.8} aria-hidden="true" />
      Voltar aos registros
    </button>
  )
}

function EntryEditor({ entry: saved, onClose }: { entry: Entry; onClose: () => void }) {
  const id = useId()
  const today = todayISO()
  const online = useOnline()
  const toast = useToast()
  const { enabled: hasPin } = usePin()
  const { mutateAsync } = useSaveEntry()
  const remove = useDeleteEntry()

  // O que não chegou ao servidor da última vez volta para a tela e para a fila.
  const [recovered] = useState(() => unsavedChanges(saved.id))
  const [entry] = useState(() => ({ ...saved, ...recovered }) as Entry)

  const [title, setTitle] = useState(entry.title)
  const [date, setDate] = useState(entry.entry_date)
  const [important, setImportant] = useState(entry.is_important)
  const [tagsText, setTagsText] = useState(entry.tags.join(', '))
  const [tagsProblem, setTagsProblem] = useState<string | undefined>()
  const [confirming, setConfirming] = useState(false)

  const persist = useCallback(
    (changes: JournalEntryChanges) => mutateAsync({ id: entry.id, changes }),
    [mutateAsync, entry.id],
  )
  const { queue, flush, status } = useAutosave<JournalEntryChanges>(persist)

  useEffect(() => {
    if (recovered) queue(recovered)
  }, [recovered, queue])

  // O diário não tem fila guardada no aparelho: tenta de novo quando a conexão volta.
  useEffect(() => {
    if (online) void flush()
  }, [online, flush])

  // Trocar de aplicativo no celular pode encerrar a página: salva antes.
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden') void flush()
    }
    document.addEventListener('visibilitychange', onHide)
    return () => document.removeEventListener('visibilitychange', onHide)
  }, [flush])

  const dirty = status === 'pending' || status === 'saving' || status === 'error'
  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  const onEditorChange = useCallback(
    ({ content, text }: EditorChange) =>
      queue({ content: content as Entry['content'], content_text: text }),
    [queue],
  )

  function changeTitle(value: string) {
    setTitle(value)
    queue({ title: value.trim() })
  }

  function changeTags(value: string) {
    setTagsText(value)
    const tags = parseTags(value).map(normalizeTag)
    const problem = tagsError(tags)
    setTagsProblem(problem)
    if (!problem) queue({ tags })
  }

  async function onDelete() {
    // Esvazia a fila antes, para nada tentar salvar um registro que já saiu.
    await flush()
    remove.mutate(entry.id, {
      onSuccess: () => {
        toast.show('Registro excluído.')
        onClose()
      },
      onError: () => toast.show('Não deu para excluir agora. Tente de novo.'),
    })
  }

  const time = timeLabel(entry.created_at, date)

  return (
    <article aria-labelledby={`${id}-day`} className={`${card} flex flex-col`}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line-soft px-5 py-3 md:px-7">
        <BackButton onClick={onClose} />
        <p className="flex items-center gap-2 text-xs text-muted">
          <LockKeyhole size={14} strokeWidth={1.7} aria-hidden="true" />
          {hasPin ? 'Privado · protegido por PIN' : 'Privado'}
        </p>
        <div className="flex gap-2">
          <button
            type="button"
            aria-pressed={important}
            onClick={() => {
              setImportant(!important)
              queue({ is_important: !important })
              void flush()
            }}
            className={`flex min-h-11 items-center gap-1.5 rounded-xl border px-3 text-sm font-medium ${
              important
                ? 'border-soft-lilac bg-lavender-mist text-plum'
                : 'border-line hover:bg-porcelain'
            }`}
          >
            <Star
              size={15}
              strokeWidth={1.7}
              aria-hidden="true"
              className={important ? 'fill-orchid text-orchid' : 'text-plum'}
            />
            Momento importante
          </button>
          <button
            type="button"
            onClick={() => setConfirming(true)}
            aria-label="Excluir registro"
            className="flex size-11 items-center justify-center rounded-xl text-muted hover:bg-porcelain hover:text-plum"
          >
            <Trash2 size={16} strokeWidth={1.6} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="flex max-w-3xl flex-col gap-5 p-5 md:px-12 md:py-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id={`${id}-day`} className="font-logo text-3xl leading-tight font-medium italic">
              {dayHeading(date, today)}
            </h2>
            {time && <p className="mt-1 text-sm text-muted">{time}</p>}
          </div>
          <div className="flex items-center gap-2 text-sm">
            <label htmlFor={`${id}-date`} className="text-muted">
              Dia
            </label>
            <input
              id={`${id}-date`}
              type="date"
              value={date}
              max={today}
              onChange={(e) => {
                const value = e.target.value
                // Ao digitar o ano, o campo passa por datas como 0002-12-14.
                if (!value || value < '1900-01-01' || value > today) return
                setDate(value)
                queue({ entry_date: value })
              }}
              className="min-h-11 rounded-lg border border-line bg-transparent px-2"
            />
          </div>
        </div>

        {!title.trim() && (
          <div role="group" aria-label="Ideias para começar" className="flex flex-wrap gap-2">
            {PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => {
                  changeTitle(prompt)
                  document.getElementById(`${id}-title`)?.focus()
                }}
                className="min-h-11 rounded-full bg-lilac-wash px-4 text-sm hover:bg-lavender-mist"
              >
                {prompt}
              </button>
            ))}
          </div>
        )}

        <div>
          <label htmlFor={`${id}-title`} className="sr-only">
            Título do registro
          </label>
          <input
            id={`${id}-title`}
            value={title}
            onChange={(e) => changeTitle(e.target.value)}
            onBlur={() => void flush()}
            maxLength={300}
            placeholder="Título, se quiser"
            className="w-full bg-transparent font-display text-xl font-semibold placeholder:text-muted/70"
          />
        </div>

        <Suspense fallback={<p className="text-muted">Abrindo o editor…</p>}>
          <NotebookEditor
            initialContent={entry.content as JSONContent}
            onChange={onEditorChange}
            label={`Texto de ${entryTitle(title)}`}
          />
        </Suspense>

        <div className="flex flex-col gap-1.5 border-t border-line-soft pt-4">
          <label htmlFor={`${id}-tags`} className="text-sm text-muted">
            Marcadores, separados por vírgula
          </label>
          <input
            id={`${id}-tags`}
            value={tagsText}
            onChange={(e) => changeTags(e.target.value)}
            onBlur={() => void flush()}
            aria-invalid={Boolean(tagsProblem)}
            aria-describedby={tagsProblem ? `${id}-tags-error` : undefined}
            placeholder="família, viagem"
            className="min-h-11 w-full rounded-xl border border-line bg-surface px-3 text-sm"
          />
          {tagsProblem && (
            <p id={`${id}-tags-error`} className="text-sm text-plum">
              {tagsProblem}
            </p>
          )}
        </div>
        <p className="min-h-5 text-xs text-muted" role="status" aria-live="polite">
          {STATUS_TEXT[status]}
        </p>
      </div>

      {confirming && (
        <Dialog title="Excluir registro" onClose={() => setConfirming(false)}>
          <p>
            Excluir o registro de {dayHeading(date, today).toLowerCase()}? Não dá para desfazer.
          </p>
          <div className="mt-5 flex justify-end gap-2">
            <button
              type="button"
              data-autofocus
              onClick={() => setConfirming(false)}
              className="min-h-11 rounded-xl px-4 text-sm"
            >
              Manter
            </button>
            <button
              type="button"
              onClick={() => void onDelete()}
              disabled={remove.isPending}
              className="min-h-11 rounded-xl bg-plum px-5 text-sm font-medium text-on-accent hover:bg-deep-aubergine disabled:opacity-60"
            >
              Excluir
            </button>
          </div>
        </Dialog>
      )}
    </article>
  )
}
