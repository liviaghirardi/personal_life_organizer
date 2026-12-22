import type { Material } from '../../lib/db'

/** Limite do bucket `materials` (50 MB). */
export const MAX_FILE_BYTES = 50 * 1024 * 1024

/**
 * Nome seguro para a chave do Storage: sem acentos, espaços ou símbolos,
 * mantendo a extensão. "Aula 3 – Revisão.pdf" → "Aula-3-Revisao.pdf".
 */
export function safeFileName(name: string): string {
  const slug = (text: string) =>
    text
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^\w-]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-+|-+$/g, '')
  const dot = name.lastIndexOf('.')
  const base = slug(dot > 0 ? name.slice(0, dot) : name)
    .slice(0, 80)
    .replace(/-+$/, '')
  const ext = dot > 0 ? slug(name.slice(dot + 1)).slice(0, 10) : ''
  return ext ? `${base || 'arquivo'}.${ext}` : base || 'arquivo'
}

/** Caminho no bucket: "<user_id>/<course_id>/<id>-<nome>". */
export function storagePath(userId: string, courseId: string, name: string, id: string): string {
  return `${userId}/${courseId}/${id}-${safeFileName(name)}`
}

/** Título inicial de um arquivo: o nome sem a extensão. */
export function fileTitle(name: string): string {
  const dot = name.lastIndexOf('.')
  const base = (dot > 0 ? name.slice(0, dot) : name).trim()
  return (base || name || 'Arquivo').slice(0, 300)
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  const mb = bytes / (1024 * 1024)
  return `${mb.toLocaleString('pt-BR', { maximumFractionDigits: mb < 10 ? 1 : 0 })} MB`
}

/** Aceita "react.dev/learn" e devolve "https://react.dev/learn"; null se não for um endereço. */
export function normalizeUrl(text: string): string | null {
  const v = text.trim()
  if (!v || /\s/.test(v)) return null
  const withScheme = /^https?:\/\//i.test(v) ? v : /^[a-z]+:/i.test(v) ? null : `https://${v}`
  if (!withScheme) return null
  try {
    const url = new URL(withScheme)
    if (!url.hostname.includes('.')) return null
    return url.href
  } catch {
    return null
  }
}

/** Domínio sem "www.", usado como título e detalhe dos links. */
export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

export type LinkDraft = { title: string; url: string }
export type LinkErrors = Partial<Record<keyof LinkDraft, string>>

export function validateLink(d: LinkDraft): LinkErrors {
  const errors: LinkErrors = {}
  if (!normalizeUrl(d.url)) errors.url = 'Cole um endereço válido, como https://react.dev.'
  if (d.title.length > 300) errors.title = 'Use até 300 caracteres.'
  return errors
}

/** Motivo para recusar um arquivo antes de enviar; null se estiver tudo certo. */
export function fileProblem(file: File): string | null {
  if (file.size === 0) return `"${file.name}" está vazio.`
  if (file.size > MAX_FILE_BYTES) return `"${file.name}" passa de 50 MB.`
  return null
}

export type FileKind = 'pdf' | 'imagem' | 'documento' | 'planilha' | 'apresentacao' | 'outro'

const KIND_BY_EXT: Record<string, FileKind> = {
  pdf: 'pdf',
  png: 'imagem',
  jpg: 'imagem',
  jpeg: 'imagem',
  gif: 'imagem',
  webp: 'imagem',
  heic: 'imagem',
  xls: 'planilha',
  xlsx: 'planilha',
  csv: 'planilha',
  ods: 'planilha',
  ppt: 'apresentacao',
  pptx: 'apresentacao',
  odp: 'apresentacao',
  key: 'apresentacao',
  doc: 'documento',
  docx: 'documento',
  odt: 'documento',
  txt: 'documento',
  md: 'documento',
}

/** Tipo do arquivo pelo mime; se o navegador não informar, pela extensão. */
export function fileKind(m: Pick<Material, 'mime_type' | 'storage_path'>): FileKind {
  const mime = m.mime_type ?? ''
  if (mime === 'application/pdf') return 'pdf'
  if (mime.startsWith('image/')) return 'imagem'
  if (/sheet|excel|csv/.test(mime)) return 'planilha'
  if (/presentation|powerpoint/.test(mime)) return 'apresentacao'
  if (/word|opendocument\.text|^text\//.test(mime)) return 'documento'
  const ext = (m.storage_path ?? '').split('.').pop()?.toLowerCase() ?? ''
  return KIND_BY_EXT[ext] ?? 'outro'
}

const KIND_LABELS: Record<FileKind, string> = {
  pdf: 'PDF',
  imagem: 'Imagem',
  documento: 'Documento',
  planilha: 'Planilha',
  apresentacao: 'Apresentação',
  outro: 'Arquivo',
}

const dateFormat = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short' })

/** "PDF · 2,4 MB · 21 de dez." ou "react.dev · 21 de dez.". */
export function materialMeta(m: Material): string {
  const when = dateFormat.format(new Date(m.created_at))
  if (m.kind === 'link') return [m.url && hostOf(m.url), when].filter(Boolean).join(' · ')
  return [KIND_LABELS[fileKind(m)], m.size_bytes != null && formatBytes(m.size_bytes), when]
    .filter(Boolean)
    .join(' · ')
}
