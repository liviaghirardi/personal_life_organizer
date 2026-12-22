import type { NotebookTag } from '../../lib/db'

export const TAG_LABELS: Record<NotebookTag, string> = {
  aula: 'Aula',
  resumo: 'Resumo',
  trabalho: 'Trabalho',
}

/** Título mostrado quando a página ainda não tem nome. */
export const UNTITLED = 'Sem título'

export const pageTitle = (title: string) => title.trim() || UNTITLED

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

/** "10 dez · Aula" (a etiqueta só quando houver). */
export function pageMeta(pageDate: string, tag: NotebookTag | null): string {
  const [, m, d] = pageDate.split('-')
  const date = `${Number(d)} ${MONTHS[Number(m) - 1]}`
  return tag ? `${date} · ${TAG_LABELS[tag]}` : date
}

/**
 * Move uma página uma casa para cima (-1) ou para baixo (+1). Devolve a nova
 * ordem e só as páginas cuja posição mudou (as posições viram 0, 1, 2…).
 */
export function movePage<T extends { id: string; position: number }>(
  pages: T[],
  id: string,
  direction: -1 | 1,
): { order: T[]; changes: { id: string; position: number }[] } {
  const from = pages.findIndex((p) => p.id === id)
  const to = from + direction
  if (from < 0 || to < 0 || to >= pages.length) return { order: pages, changes: [] }
  const order = [...pages]
  ;[order[from], order[to]] = [order[to], order[from]]
  const changes = order
    .map((p, i) => ({ id: p.id, position: i, before: p.position }))
    .filter((p) => p.position !== p.before)
    .map(({ id: pageId, position }) => ({ id: pageId, position }))
  return { order: order.map((p, i) => ({ ...p, position: i })), changes }
}

// ------------------------------------------------------------------- menu "/"

export type SlashCommandId =
  | 'titulo'
  | 'subtitulo'
  | 'lista'
  | 'numerada'
  | 'checklist'
  | 'destaque'
  | 'codigo'
  | 'citacao'
  | 'divisor'

export type SlashCommand = {
  id: SlashCommandId
  label: string
  hint: string
  keywords: string[]
}

export const SLASH_COMMANDS: SlashCommand[] = [
  { id: 'titulo', label: 'Título', hint: 'Seção grande', keywords: ['h2', 'heading', 'cabecalho'] },
  { id: 'subtitulo', label: 'Subtítulo', hint: 'Seção menor', keywords: ['h3'] },
  { id: 'lista', label: 'Lista', hint: 'Itens com marcador', keywords: ['bullet', 'topicos'] },
  { id: 'numerada', label: 'Lista numerada', hint: '1, 2, 3…', keywords: ['ordenada', 'numeros'] },
  {
    id: 'checklist',
    label: 'Checklist',
    hint: 'Tarefas para marcar',
    keywords: ['tarefa', 'todo', 'caixa'],
  },
  {
    id: 'destaque',
    label: 'Destaque',
    hint: 'Marca-texto no que importa',
    keywords: ['marca', 'highlight', 'importante'],
  },
  { id: 'codigo', label: 'Código', hint: 'Bloco de código', keywords: ['code', 'programacao'] },
  { id: 'citacao', label: 'Citação', hint: 'Trecho em destaque', keywords: ['quote', 'nota'] },
  {
    id: 'divisor',
    label: 'Divisor',
    hint: 'Linha separando partes',
    keywords: ['linha', 'separador', 'hr'],
  },
]

const normalize = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim()

/** Filtra o menu pelo que foi digitado depois da "/" (sem ligar para acentos). */
export function filterSlashCommands(query: string): SlashCommand[] {
  const q = normalize(query)
  if (!q) return SLASH_COMMANDS
  return SLASH_COMMANDS.filter((c) =>
    [c.label, ...c.keywords].some((word) => normalize(word).includes(q)),
  )
}

/** Limite do texto puro salvo para a busca (o banco aceita até 500 mil). */
export const SEARCH_TEXT_MAX = 500_000

// ------------------------------------------------------------------- busca

/** O que está sendo buscado no caderno: texto e/ou etiqueta. */
export type SearchState = { query: string; tag: NotebookTag | null }

export const isSearching = (s: SearchState) => s.query.trim() !== '' || s.tag !== null

/**
 * Separa o trecho da busca em partes, marcando os termos achados (o banco
 * os cerca com ⟦ e ⟧). Texto puro: nada vira HTML.
 */
export function highlightParts(snippet: string): { text: string; hit: boolean }[] {
  const parts: { text: string; hit: boolean }[] = []
  for (const [i, piece] of snippet.split(/[⟦⟧]/).entries()) {
    if (piece) parts.push({ text: piece, hit: i % 2 === 1 })
  }
  return parts
}

/** "1 página encontrada", "3 páginas encontradas", "Nada encontrado". */
export function resultsLabel(count: number): string {
  if (count === 0) return 'Nada encontrado'
  return count === 1 ? '1 página encontrada' : `${count} páginas encontradas`
}
