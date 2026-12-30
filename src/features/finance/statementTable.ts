/**
 * Extrato do Mercado Pago em PDF: dos textos soltos na página para uma tabela,
 * do mesmo jeito que sai de um CSV. Só passa adiante o que fecha com os saldos.
 */
import { parseCsvDate, parseSignedCents } from './csvImport'

/** Um pedaço de texto e onde ele está; o y cresce de baixo para cima. */
export type PdfText = { str: string; x: number; y: number }

export type StatementTable = {
  rows: string[][]
  /** Nome de quem é a conta, para reconhecer transferências próprias. */
  holder: string | null
}

export const PDF_HEADER = ['Data', 'Descrição', 'Identificador', 'Valor', 'Saldo']

const UNSUPPORTED =
  'Por enquanto só lemos o PDF do extrato do Mercado Pago. Se o seu banco exporta em CSV, use o CSV.'
const MISMATCH =
  'A soma das linhas não bateu com o saldo deste PDF, então nada foi lido. Baixe o extrato de novo e tente outra vez.'

const MONEY = /-?\s*R\$\s*-?\s*[\d.]+,\d{2}/g
const sameLine = (a: PdfText, b: PdfText) => Math.abs(a.y - b.y) <= 2

const byPosition = (a: PdfText, b: PdfText) => (sameLine(a, b) ? a.x - b.x : b.y - a.y)
const joinText = (items: PdfText[]) => items.map((i) => i.str.trim()).join(' ')
const nearest = (dates: PdfText[], item: PdfText) =>
  dates.reduce((a, b) => (Math.abs(b.y - item.y) < Math.abs(a.y - item.y) ? b : a))

/** Entre as linhas da mesma descrição há 12 pontos; entre um movimento e outro, 23 ou mais. */
const LINE_GAP = 17

/** Linhas próximas formam a descrição de um movimento só, de cima para baixo. */
function textBlocks(items: PdfText[]): PdfText[][] {
  const blocks: PdfText[][] = []
  for (const item of [...items].sort(byPosition)) {
    const last = blocks.at(-1)
    if (last && last.at(-1)!.y - item.y <= LINE_GAP) last.push(item)
    else blocks.push([item])
  }
  return blocks
}

/** Valor escrito à direita de um rótulo ("Saldo inicial:"), em centavos. */
function labeled(items: PdfText[], label: RegExp): number | null {
  const at = items.find((i) => label.test(i.str))
  if (!at) return null
  const text = items
    .filter((i) => sameLine(i, at) && i.x >= at.x)
    .sort((a, b) => a.x - b.x)
    .map((i) => i.str)
    .join(' ')
  const money = text.slice(text.search(label)).match(MONEY)
  return money ? parseSignedCents(money[0]) : null
}

export function readStatementPages(pages: PdfText[][]): StatementTable {
  const clean = pages.map((page) => page.filter((i) => i.str.trim() !== ''))
  const first = clean[0] ?? []
  const title = first.findIndex((i) => /extrato de conta/i.test(i.str))
  const headers = clean.map((page) => page.find((i) => /^id da opera/i.test(i.str.trim())))
  if (title < 0 || !headers.some(Boolean)) throw new Error(UNSUPPORTED)

  const below = first[title + 1]?.str.trim()
  const holder = below && !/\d|:/.test(below) ? below : null

  const rows: string[][] = [PDF_HEADER]
  const opening = labeled(first, /saldo inicial/i)
  const closing = labeled(first, /saldo final/i)
  if (opening === null || closing === null) throw new Error(UNSUPPORTED)
  let balance = opening
  // Começo de uma descrição que termina na página seguinte.
  let pending = ''

  clean.forEach((page, p) => {
    const id = headers[p]
    if (!id) {
      // Página sem tabela: tudo bem, desde que não tenha movimento nela.
      if (page.some((i) => parseCsvDate(i.str) && i.x < 80)) throw new Error(MISMATCH)
      return
    }
    const desc = page.find((i) => sameLine(i, id) && /^descri/i.test(i.str.trim()))
    if (!desc) throw new Error(UNSUPPORTED)
    const body = page.filter((i) => i.y < id.y - 2)
    const dates = body.filter((i) => i.x < desc.x - 5 && parseCsvDate(i.str) !== null)
    const lines = new Map<PdfText, PdfText[]>(dates.map((d) => [d, []]))
    let continued = pending
    pending = ''
    const blocks = textBlocks(body.filter((i) => i.x >= desc.x - 5 && i.x < id.x - 5))
    blocks.forEach((block, n) => {
      const inside = dates.filter((d) => d.y <= block[0].y + 4 && d.y >= block.at(-1)!.y - 4)
      if (inside.length > 0) {
        for (const item of block) lines.get(nearest(inside, item))!.push(item)
        return
      }
      // Sem data ao lado: a linha foi cortada pela virada da página.
      if (n === blocks.length - 1 && p < clean.length - 1) pending = joinText(block)
      else if (n === 0 && rows.length > 1) rows.at(-1)![1] += ` ${joinText(block)}`
      else throw new Error(MISMATCH)
    })
    for (const date of dates) {
      const right = body
        .filter((i) => sameLine(i, date) && i.x >= id.x - 5)
        .sort((a, b) => a.x - b.x)
      const operation = right.find((i) => /^\d{5,}$/.test(i.str.trim()))
      const money = right
        .filter((i) => i !== operation)
        .map((i) => i.str)
        .join(' ')
        .match(MONEY)
      const value = money && parseSignedCents(money[0])
      const after = money?.[1] ? parseSignedCents(money[1]) : null
      if (!money || value === null || after === null || balance + value !== after)
        throw new Error(MISMATCH)
      balance = after
      const description = `${continued} ${joinText(lines.get(date)!)}`.trim()
      continued = ''
      rows.push([
        date.str.trim(),
        description,
        operation?.str.trim() ?? '',
        money[0].trim(),
        money[1].trim(),
      ])
    }
  })
  if (rows.length === 1) throw new Error('Este extrato não tem nenhum movimento.')
  if (balance !== closing) throw new Error(MISMATCH)
  return { rows, holder }
}
