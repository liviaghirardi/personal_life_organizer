import { todayISO } from '../../lib/dates'
import type { InboxEntry, ItemArea, ItemKind } from '../../lib/db'
import { parseRRule } from './recurrence'

/** Valores de um item como ficam no formulário (strings vazias = sem valor). */
export type ItemDraft = {
  kind: ItemKind
  title: string
  area: ItemArea
  notes: string
  /** AAAA-MM-DD ou '' */
  date: string
  /** HH:MM ou '' */
  startTime: string
  endTime: string
  rrule: string | null
}

export type ItemDraftErrors = Partial<Record<'title' | 'date' | 'startTime' | 'endTime', string>>

export const KIND_LABELS: Record<Exclude<ItemKind, 'habito'>, string> = {
  tarefa: 'Tarefa',
  evento: 'Evento',
  lembrete: 'Lembrete',
}

const TITLE_MAX = 300

function pad(n: number) {
  return String(n).padStart(2, '0')
}

/** Rascunho de item a partir de uma captura: a 1ª linha vira o título, o resto vira nota. */
export function draftFromInboxEntry(entry: InboxEntry, now = new Date()): ItemDraft {
  const text = entry.content.trim()
  const [firstLine, ...rest] = text.split('\n')
  let title = firstLine.trim()
  let notes = rest.join('\n').trim()
  if (title.length > TITLE_MAX) {
    notes = [title, notes].filter(Boolean).join('\n\n')
    title = `${title.slice(0, TITLE_MAX - 1).trimEnd()}…`
  }

  let date = ''
  let startTime = ''
  if (entry.remind_at) {
    const at = new Date(entry.remind_at)
    date = `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`
    startTime = `${pad(at.getHours())}:${pad(at.getMinutes())}`
  } else if (entry.rrule) {
    date = todayISO(now)
  }

  return {
    kind: entry.remind_at ? 'lembrete' : 'tarefa',
    title,
    area: entry.area ?? 'geral',
    notes,
    date,
    startTime,
    endTime: '',
    rrule: entry.rrule,
  }
}

/** Confere o rascunho e devolve mensagens claras para cada campo com problema. */
export function validateItemDraft(d: ItemDraft): ItemDraftErrors {
  const errors: ItemDraftErrors = {}
  const title = d.title.trim()
  if (!title) errors.title = 'Dê um nome para o item.'
  else if (title.length > TITLE_MAX) errors.title = `Use até ${TITLE_MAX} caracteres no nome.`

  if (d.kind === 'evento' && !d.date) errors.date = 'Escolha o dia do evento.'
  if (d.kind === 'lembrete') {
    if (!d.date) errors.date = 'Escolha o dia do lembrete.'
    if (!d.startTime) errors.startTime = 'Escolha a hora do lembrete.'
  }
  if (d.rrule && !d.date) errors.date = 'Para repetir, escolha a data de início.'
  if (d.rrule && !parseRRule(d.rrule)) errors.date = 'Essa repetição não é válida.'
  if (d.startTime && !d.date) errors.date ??= 'Escolha o dia para usar um horário.'
  if (d.endTime && !d.startTime) errors.startTime ??= 'Escolha o horário de início.'
  if (d.endTime && d.startTime && d.endTime <= d.startTime) {
    errors.endTime = 'O fim precisa ser depois do início.'
  }
  return errors
}

/** Lembrete avisa na hora marcada; os outros tipos não têm aviso por padrão. */
export function reminderMinutesFor(kind: ItemKind): number | null {
  return kind === 'lembrete' ? 0 : null
}
