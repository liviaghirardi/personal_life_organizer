import type { JSONContent } from '@tiptap/core'
import { ChevronDown, ChevronUp, FilePlus2, NotebookPen, Trash2 } from 'lucide-react'
import { lazy, type ReactNode, Suspense, useCallback, useId, useState } from 'react'
import { useSearchParams } from 'react-router'
import type { NotebookPage, NotebookPageChanges, NotebookPageMeta, NotebookTag } from '../../lib/db'
import { useToast } from '../../ui/useToast'
import { nextPosition } from './contest'
import type { EditorChange } from './NotebookEditor'
import { movePage, pageMeta, pageTitle, TAG_LABELS, UNTITLED } from './notebook'
import { useCreatePage, useDeletePage, useMovePage, usePage, usePages, useSavePage } from './hooks'
import { type SaveStatus, useAutosave } from './useAutosave'

// O editor (Tiptap) é pesado: só carrega quando uma página é aberta.
const NotebookEditor = lazy(() =>
  import('./NotebookEditor').then((m) => ({ default: m.NotebookEditor })),
)

const card = 'rounded-card border border-line bg-surface'
const iconButton =
  'flex size-9 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-porcelain hover:text-plum disabled:opacity-30 disabled:hover:bg-transparent'

/** Caderno da disciplina: lista de páginas à esquerda, a página aberta à direita. */
export function NotebookSection({
  courseId,
  courseName,
}: {
  courseId: string
  courseName: string
}) {
  const pages = usePages(courseId)
  const create = useCreatePage(courseId)
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const list = pages.data ?? []
  const asked = params.get('pagina')
  const selectedId = list.some((p) => p.id === asked) ? asked : (list[0]?.id ?? null)

  const select = useCallback(
    (id: string | null) =>
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          if (id) next.set('pagina', id)
          else next.delete('pagina')
          return next
        },
        { replace: true },
      ),
    [setParams],
  )

  function onCreate() {
    create.mutate(nextPosition(list), {
      onSuccess: (page) => select(page.id),
      onError: () => toast.show('Não deu para criar a página agora. Tente de novo.'),
    })
  }

  if (pages.isError) {
    return (
      <div className={`${card} p-5`}>
        <p>Não deu para carregar o caderno agora.</p>
        <button
          type="button"
          onClick={() => void pages.refetch()}
          className="mt-3 min-h-11 font-medium text-plum underline-offset-4 hover:underline"
        >
          Tentar de novo
        </button>
      </div>
    )
  }
  if (!pages.data) {
    return (
      <p className="text-muted" role="status">
        Carregando o caderno…
      </p>
    )
  }

  const newPageButton = (
    <button
      type="button"
      onClick={onCreate}
      disabled={create.isPending}
      className="flex min-h-11 items-center gap-2 rounded-xl bg-plum px-4 text-sm font-semibold text-on-accent hover:bg-deep-aubergine disabled:opacity-60"
    >
      <FilePlus2 size={16} strokeWidth={1.8} aria-hidden="true" />
      Nova página
    </button>
  )

  if (list.length === 0) {
    return (
      <div className={`${card} flex flex-col items-center p-8 text-center`}>
        <NotebookPen size={32} strokeWidth={1.4} aria-hidden="true" className="text-orchid" />
        <p className="mt-3 font-medium">O caderno de {courseName} está em branco.</p>
        <p className="mt-1 mb-4 max-w-sm text-sm text-muted">
          Crie uma página para cada aula, resumo ou trabalho. Tudo salva sozinho.
        </p>
        {newPageButton}
      </div>
    )
  }

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-[16rem_minmax(0,1fr)] md:items-start">
      <PageList
        courseId={courseId}
        pages={list}
        selectedId={selectedId}
        onSelect={select}
        newPageButton={newPageButton}
      />
      {selectedId && <PagePanel key={selectedId} pageId={selectedId} courseId={courseId} />}
    </div>
  )
}

function PageList({
  courseId,
  pages,
  selectedId,
  onSelect,
  newPageButton,
}: {
  courseId: string
  pages: NotebookPageMeta[]
  selectedId: string | null
  onSelect: (id: string | null) => void
  newPageButton: ReactNode
}) {
  const move = useMovePage(courseId)
  const remove = useDeletePage(courseId)
  const toast = useToast()
  const [confirming, setConfirming] = useState<string | null>(null)

  function onMove(id: string, direction: -1 | 1) {
    const { order, changes } = movePage(pages, id, direction)
    if (changes.length === 0) return
    move.mutate(
      { order, changes },
      { onError: () => toast.show('Não deu para mudar a ordem agora. Tente de novo.') },
    )
  }

  function onDelete(page: NotebookPageMeta) {
    const index = pages.findIndex((p) => p.id === page.id)
    const neighbor = pages[index + 1] ?? pages[index - 1] ?? null
    remove.mutate(page.id, {
      onSuccess: () => {
        setConfirming(null)
        if (page.id === selectedId) onSelect(neighbor?.id ?? null)
        toast.show(`"${pageTitle(page.title)}" excluída.`)
      },
      onError: () => toast.show('Não deu para excluir agora. Tente de novo.'),
    })
  }

  return (
    <nav aria-label="Páginas do caderno" className={`${card} flex flex-col gap-3 p-3`}>
      <div className="flex items-center justify-between gap-2 px-1">
        <h2 className="text-sm font-medium text-muted">Páginas</h2>
      </div>
      <ul className="flex flex-col gap-0.5">
        {pages.map((p, i) => {
          const title = pageTitle(p.title)
          const current = p.id === selectedId
          return (
            <li key={p.id}>
              {confirming === p.id ? (
                <div
                  role="group"
                  aria-label={`Confirmar exclusão de ${title}`}
                  className="flex flex-col gap-2 rounded-lg bg-rose-dust/15 p-2.5"
                >
                  <p className="text-sm">Excluir "{title}"?</p>
                  <div className="flex justify-end gap-1">
                    <button
                      type="button"
                      onClick={() => setConfirming(null)}
                      className="min-h-9 rounded-lg px-3 text-sm"
                    >
                      Manter
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(p)}
                      disabled={remove.isPending}
                      className="min-h-9 rounded-lg bg-plum px-3 text-sm font-medium text-on-accent disabled:opacity-60"
                    >
                      Excluir
                    </button>
                  </div>
                </div>
              ) : (
                <div
                  className={`group flex items-center gap-1 rounded-lg pr-1 ${
                    current ? 'bg-lavender-mist' : 'hover:bg-porcelain'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelect(p.id)}
                    aria-current={current ? 'page' : undefined}
                    aria-label={`${title}, ${pageMeta(p.page_date, p.tag)}`}
                    className="flex min-h-11 min-w-0 flex-1 flex-col items-start justify-center px-2.5 py-1.5 text-left"
                  >
                    <span className={`w-full truncate text-sm ${current ? 'font-semibold' : ''}`}>
                      {title}
                    </span>{' '}
                    <span className="text-xs text-muted">{pageMeta(p.page_date, p.tag)}</span>
                  </button>
                  <span className="flex opacity-100 md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100">
                    <button
                      type="button"
                      onClick={() => onMove(p.id, -1)}
                      disabled={i === 0 || move.isPending}
                      aria-label={`Subir ${title}`}
                      className={iconButton}
                    >
                      <ChevronUp size={16} strokeWidth={1.8} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onMove(p.id, 1)}
                      disabled={i === pages.length - 1 || move.isPending}
                      aria-label={`Descer ${title}`}
                      className={iconButton}
                    >
                      <ChevronDown size={16} strokeWidth={1.8} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirming(p.id)}
                      aria-label={`Excluir ${title}`}
                      className={iconButton}
                    >
                      <Trash2 size={15} strokeWidth={1.6} aria-hidden="true" />
                    </button>
                  </span>
                </div>
              )}
            </li>
          )
        })}
      </ul>
      {newPageButton}
    </nav>
  )
}

function PagePanel({ pageId, courseId }: { pageId: string; courseId: string }) {
  const page = usePage(pageId)
  // Com internet, espera a versão mais nova: o editor só lê o documento ao abrir.
  // Depois de aberto, ele é a fonte de verdade e não fecha por causa de uma recarga.
  const [opened, setOpened] = useState<NotebookPage | null>(null)
  if (!opened && page.data && page.fetchStatus !== 'fetching') setOpened(page.data)
  if (opened) return <PageEditor page={opened} courseId={courseId} />
  if (page.isError) {
    return (
      <div className={`${card} p-5`}>
        <p>Não deu para abrir a página agora.</p>
        <button
          type="button"
          onClick={() => void page.refetch()}
          className="mt-3 min-h-11 font-medium text-plum underline-offset-4 hover:underline"
        >
          Tentar de novo
        </button>
      </div>
    )
  }
  return (
    <p className="text-muted" role="status">
      {page.data === null ? 'Esta página não existe mais.' : 'Abrindo a página…'}
    </p>
  )
}

const STATUS_TEXT: Record<SaveStatus, string> = {
  idle: '',
  pending: 'Editando…',
  saving: 'Salvando…',
  saved: 'Salvo',
  error: 'Não deu para salvar. Vamos tentar de novo na próxima mudança.',
}

/** A página aberta: título, data, etiqueta e o editor, tudo com salvamento automático. */
function PageEditor({ page, courseId }: { page: NotebookPage; courseId: string }) {
  const id = useId()
  const { mutateAsync } = useSavePage(courseId)
  const [title, setTitle] = useState(page.title === UNTITLED ? '' : page.title)
  const [pageDate, setPageDate] = useState(page.page_date)
  const [tag, setTag] = useState<NotebookTag | null>(page.tag)
  const persist = useCallback(
    (changes: NotebookPageChanges) => mutateAsync({ id: page.id, changes }),
    [mutateAsync, page.id],
  )
  const autosave = useAutosave<NotebookPageChanges>(persist)
  const { queue } = autosave

  const onEditorChange = useCallback(
    ({ content, text }: EditorChange) =>
      queue({ content: content as NotebookPage['content'], content_text: text }),
    [queue],
  )

  return (
    <article className={`${card} flex flex-col gap-4 p-5 md:p-7`} aria-labelledby={`${id}-title`}>
      <div className="flex flex-col gap-3">
        <label htmlFor={`${id}-title`} className="sr-only">
          Título da página
        </label>
        <input
          id={`${id}-title`}
          value={title}
          onChange={(e) => {
            setTitle(e.target.value)
            queue({ title: e.target.value.trim() || UNTITLED })
          }}
          onBlur={() => void autosave.flush()}
          maxLength={300}
          placeholder={UNTITLED}
          className="w-full bg-transparent font-display text-2xl font-semibold placeholder:text-muted/60 focus:outline-none md:text-3xl"
        />
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
          <dl className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <div className="flex items-center gap-2">
              <dt>
                <label htmlFor={`${id}-date`} className="text-muted">
                  Data
                </label>
              </dt>
              <dd>
                <input
                  id={`${id}-date`}
                  type="date"
                  value={pageDate}
                  onChange={(e) => {
                    if (!e.target.value) return
                    setPageDate(e.target.value)
                    queue({ page_date: e.target.value })
                  }}
                  className="min-h-9 rounded-lg border border-transparent bg-transparent px-1.5 hover:border-line"
                />
              </dd>
            </div>
            <div className="flex items-center gap-2">
              <dt>
                <label htmlFor={`${id}-tag`} className="text-muted">
                  Etiqueta
                </label>
              </dt>
              <dd>
                <select
                  id={`${id}-tag`}
                  value={tag ?? ''}
                  onChange={(e) => {
                    const value = (e.target.value || null) as NotebookTag | null
                    setTag(value)
                    queue({ tag: value })
                  }}
                  className="min-h-9 rounded-lg border border-transparent bg-transparent px-1.5 hover:border-line"
                >
                  <option value="">Sem etiqueta</option>
                  {(Object.keys(TAG_LABELS) as NotebookTag[]).map((t) => (
                    <option key={t} value={t}>
                      {TAG_LABELS[t]}
                    </option>
                  ))}
                </select>
              </dd>
            </div>
          </dl>
          <p className="ml-auto text-xs text-muted" role="status" aria-live="polite">
            {STATUS_TEXT[autosave.status]}
          </p>
        </div>
      </div>
      <hr className="border-line-soft" />
      <Suspense fallback={<p className="text-muted">Abrindo o editor…</p>}>
        <NotebookEditor
          initialContent={page.content as JSONContent}
          onChange={onEditorChange}
          label={`Conteúdo de ${pageTitle(title)}`}
        />
      </Suspense>
    </article>
  )
}
