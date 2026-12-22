import {
  ExternalLink,
  File,
  FileImage,
  FileSpreadsheet,
  FileText,
  Link2,
  Pencil,
  Presentation,
  Trash2,
  Upload,
} from 'lucide-react'
import { type DragEvent, type FormEvent, useId, useRef, useState } from 'react'
import { useAuth } from '../../lib/auth'
import type { Material } from '../../lib/db'
import { useToast } from '../../ui/useToast'
import { materialFileUrl } from './api'
import { field } from './Field'
import {
  useCreateLinkMaterial,
  useDeleteMaterial,
  useMaterials,
  useRenameMaterial,
  useUploadMaterial,
} from './hooks'
import {
  fileKind,
  fileProblem,
  hostOf,
  type LinkErrors,
  materialMeta,
  normalizeUrl,
  validateLink,
} from './materials'

const card = 'rounded-card border border-line bg-white p-5'

/** Materiais da disciplina: arquivos no Storage e links externos. */
export function MaterialsSection({ courseId }: { courseId: string }) {
  const materials = useMaterials(courseId)
  const count = materials.data?.length ?? 0

  return (
    <section className={card} aria-labelledby="materiais-titulo">
      <div className="mb-4 flex items-baseline justify-between gap-3">
        <h2 id="materiais-titulo" className="font-display text-lg font-semibold">
          Materiais
        </h2>
        {count > 0 && (
          <span className="text-[12.5px] text-muted">
            {count === 1 ? '1 material' : `${count} materiais`}
          </span>
        )}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <FileDrop courseId={courseId} />
        <LinkForm courseId={courseId} />
      </div>

      <div className="mt-5">
        {materials.isError ? (
          <div>
            <p>Não deu para carregar os materiais agora.</p>
            <button
              type="button"
              onClick={() => void materials.refetch()}
              className="mt-2 min-h-11 font-medium text-plum underline-offset-4 hover:underline"
            >
              Tentar de novo
            </button>
          </div>
        ) : !materials.data ? (
          <p className="text-muted" role="status">
            Carregando materiais…
          </p>
        ) : materials.data.length === 0 ? (
          <p className="text-sm text-muted">
            Nenhum material ainda. Envie slides, PDFs e listas, ou guarde os links das aulas.
          </p>
        ) : (
          <ul aria-label="Materiais da disciplina">
            {materials.data.map((m) => (
              <MaterialRow key={m.id} material={m} courseId={courseId} />
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}

function FileDrop({ courseId }: { courseId: string }) {
  const id = useId()
  const { user } = useAuth()
  const upload = useUploadMaterial(courseId, user?.id ?? '')
  const toast = useToast()
  const input = useRef<HTMLInputElement>(null)
  const [sending, setSending] = useState<string[]>([])
  const [problems, setProblems] = useState<string[]>([])
  const [over, setOver] = useState(false)

  async function send(files: File[]) {
    if (files.length === 0 || !user) return
    const found = files.map(fileProblem).filter((p): p is string => Boolean(p))
    const ok = files.filter((f) => !fileProblem(f))
    setProblems(found)
    let sent = 0
    for (const file of ok) {
      setSending((s) => [...s, file.name])
      try {
        await upload.mutateAsync(file)
        sent++
      } catch {
        setProblems((p) => [...p, `Não deu para enviar "${file.name}". Tente de novo.`])
      } finally {
        setSending((s) => s.filter((n) => n !== file.name))
      }
    }
    if (sent) toast.show(sent === 1 ? 'Arquivo enviado.' : `${sent} arquivos enviados.`)
  }

  function onDrop(e: DragEvent) {
    e.preventDefault()
    setOver(false)
    void send(Array.from(e.dataTransfer.files))
  }

  return (
    <div className="flex flex-col gap-2">
      <div
        onDragOver={(e) => {
          e.preventDefault()
          setOver(true)
        }}
        onDragLeave={() => setOver(false)}
        onDrop={onDrop}
        className={`flex flex-1 flex-col items-center justify-center gap-2 rounded-xl border border-dashed p-4 text-center ${
          over ? 'border-plum bg-lavender-mist' : 'border-line'
        }`}
      >
        <Upload size={22} strokeWidth={1.5} aria-hidden="true" className="text-orchid" />
        <p className="text-sm text-muted">Arraste arquivos aqui ou</p>
        <button
          type="button"
          onClick={() => input.current?.click()}
          className="min-h-11 rounded-xl border border-line bg-white px-4 text-sm font-medium hover:border-soft-lilac"
        >
          Escolher arquivos
        </button>
        <p id={`${id}-hint`} className="text-[12px] text-muted">
          Até 50 MB por arquivo.
        </p>
        <input
          ref={input}
          type="file"
          multiple
          aria-label="Enviar arquivos"
          aria-describedby={`${id}-hint`}
          className="sr-only"
          tabIndex={-1}
          onChange={(e) => {
            const files = Array.from(e.target.files ?? [])
            e.target.value = ''
            void send(files)
          }}
        />
      </div>
      {sending.length > 0 && (
        <p role="status" className="text-sm text-muted">
          Enviando {sending.join(', ')}…
        </p>
      )}
      {problems.length > 0 && (
        <ul role="alert" className="text-sm text-plum">
          {problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
    </div>
  )
}

function LinkForm({ courseId }: { courseId: string }) {
  const id = useId()
  const [url, setUrl] = useState('')
  const [title, setTitle] = useState('')
  const [errors, setErrors] = useState<LinkErrors>({})
  const [serverError, setServerError] = useState<string | null>(null)
  const create = useCreateLinkMaterial(courseId)
  const toast = useToast()

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const found = validateLink({ url, title })
    setErrors(found)
    const href = normalizeUrl(url)
    if (found.url || found.title || !href) {
      document.getElementById(`${id}-${found.url ? 'url' : 'title'}`)?.focus()
      return
    }
    setServerError(null)
    try {
      await create.mutateAsync({ url: href, title: title.trim() || hostOf(href) })
      setUrl('')
      setTitle('')
      toast.show('Link salvo.')
      document.getElementById(`${id}-url`)?.focus()
    } catch {
      setServerError('Não deu para salvar o link agora. Tente de novo.')
    }
  }

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      aria-label="Salvar link"
      className="flex flex-col gap-2 rounded-xl border border-line p-4"
    >
      <label htmlFor={`${id}-url`} className="text-sm text-muted">
        Link
      </label>
      <input
        id={`${id}-url`}
        type="url"
        inputMode="url"
        value={url}
        onChange={(e) => setUrl(e.target.value)}
        placeholder="https://"
        maxLength={2000}
        aria-invalid={errors.url ? true : undefined}
        aria-describedby={errors.url ? `${id}-url-error` : undefined}
        className={field}
      />
      {errors.url && (
        <p id={`${id}-url-error`} className="text-sm text-plum">
          {errors.url}
        </p>
      )}
      <label htmlFor={`${id}-title`} className="text-sm text-muted">
        Nome <span className="text-muted/80">(opcional)</span>
      </label>
      <input
        id={`${id}-title`}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Ex.: Gravação da aula 5"
        maxLength={300}
        className={field}
      />
      {serverError && (
        <p role="alert" className="text-sm text-plum">
          {serverError}
        </p>
      )}
      <button
        type="submit"
        disabled={create.isPending}
        className="mt-1 flex min-h-11 items-center justify-center gap-2 rounded-xl bg-plum px-4 text-sm font-medium text-white hover:bg-deep-aubergine disabled:opacity-60"
      >
        <Link2 size={16} strokeWidth={1.8} aria-hidden="true" />
        {create.isPending ? 'Salvando…' : 'Salvar link'}
      </button>
    </form>
  )
}

function MaterialIcon({ material }: { material: Material }) {
  const props = { size: 18, strokeWidth: 1.6, 'aria-hidden': true } as const
  if (material.kind === 'link') return <Link2 {...props} />
  switch (fileKind(material)) {
    case 'pdf':
    case 'documento':
      return <FileText {...props} />
    case 'imagem':
      return <FileImage {...props} />
    case 'planilha':
      return <FileSpreadsheet {...props} />
    case 'apresentacao':
      return <Presentation {...props} />
    default:
      return <File {...props} />
  }
}

function MaterialRow({ material: m, courseId }: { material: Material; courseId: string }) {
  const [renaming, setRenaming] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [opening, setOpening] = useState(false)
  const cancelRename = useRef(false)
  const rename = useRenameMaterial(courseId)
  const remove = useDeleteMaterial(courseId)
  const toast = useToast()

  async function openFile() {
    if (!m.storage_path) return
    // A janela abre já no clique, para o navegador não bloquear; o endereço vem depois.
    const win = window.open('', '_blank')
    setOpening(true)
    try {
      const url = await materialFileUrl(m.storage_path)
      if (win) {
        win.opener = null
        win.location.href = url
      } else {
        window.open(url, '_blank', 'noopener')
      }
    } catch {
      win?.close()
      toast.show('Não deu para abrir o arquivo agora. Tente de novo.')
    } finally {
      setOpening(false)
    }
  }

  function saveTitle(value: string) {
    setRenaming(false)
    if (cancelRename.current) {
      cancelRename.current = false
      return
    }
    const title = value.trim()
    if (!title || title === m.title) return
    rename.mutate(
      { id: m.id, title: title.slice(0, 300) },
      { onError: () => toast.show('Não deu para renomear agora. Tente de novo.') },
    )
  }

  async function onDelete() {
    try {
      await remove.mutateAsync(m)
      toast.show(m.kind === 'link' ? 'Link excluído.' : 'Arquivo excluído.')
    } catch {
      setConfirming(false)
      toast.show('Não deu para excluir agora. Tente de novo.')
    }
  }

  const titleClass = 'block truncate text-left font-medium hover:text-plum hover:underline'

  return (
    <li className="flex min-h-14 items-center gap-3 border-b border-line-soft py-2 last:border-b-0">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-lavender-mist text-plum">
        <MaterialIcon material={m} />
      </span>
      <div className="min-w-0 flex-1">
        {renaming ? (
          <input
            autoFocus
            defaultValue={m.title}
            aria-label={`Novo nome de ${m.title}`}
            maxLength={300}
            onBlur={(e) => saveTitle(e.target.value)}
            onKeyDown={(e) => {
              // Enter e Escape só tiram o foco; quem salva é o blur (Escape avisa para não salvar).
              if (e.key === 'Enter') e.currentTarget.blur()
              if (e.key === 'Escape') {
                cancelRename.current = true
                e.currentTarget.blur()
              }
            }}
            className={`${field} min-h-9`}
          />
        ) : m.kind === 'link' && m.url ? (
          <a
            href={m.url}
            target="_blank"
            rel="noopener noreferrer"
            className={titleClass}
            aria-label={`${m.title} (abre em nova aba)`}
          >
            {m.title}
            <ExternalLink
              size={13}
              strokeWidth={1.8}
              aria-hidden="true"
              className="ml-1 inline align-baseline text-muted"
            />
          </a>
        ) : (
          <button
            type="button"
            onClick={() => void openFile()}
            disabled={opening}
            className={`${titleClass} max-w-full disabled:opacity-60`}
            aria-label={`Abrir ${m.title}`}
          >
            {m.title}
          </button>
        )}
        <p className="text-[12.5px] text-muted">{materialMeta(m)}</p>
      </div>

      {confirming ? (
        <div role="group" aria-label={`Excluir ${m.title}?`} className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setConfirming(false)}
            className="min-h-11 rounded-xl px-3 text-sm"
          >
            Manter
          </button>
          <button
            type="button"
            onClick={() => void onDelete()}
            disabled={remove.isPending}
            className="min-h-11 rounded-xl bg-plum px-3 text-sm font-medium text-white hover:bg-deep-aubergine disabled:opacity-60"
          >
            Excluir
          </button>
        </div>
      ) : (
        <div className="flex shrink-0">
          <button
            type="button"
            onClick={() => setRenaming(true)}
            aria-label={`Renomear ${m.title}`}
            className="flex size-11 items-center justify-center rounded-xl text-muted hover:bg-porcelain hover:text-plum"
          >
            <Pencil size={15} strokeWidth={1.6} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setConfirming(true)}
            aria-label={`Excluir ${m.title}`}
            className="flex size-11 items-center justify-center rounded-xl text-muted hover:bg-rose-dust/15 hover:text-plum"
          >
            <Trash2 size={15} strokeWidth={1.6} aria-hidden="true" />
          </button>
        </div>
      )}
    </li>
  )
}
