import { todayISO } from '../../lib/dates'
import type { InboxEntry, Item, ItemArea, ItemKind, NewItem } from '../../lib/db'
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
  /** Minutos antes do horário (ou do início do dia); null = sem lembrete. */
  reminderMinutes: number | null
  isPriority: boolean
}

export type ItemDraftErrors = Partial<
  Record<'title' | 'date' | 'startTime' | 'endTime' | 'reminder', string>
>

export const KIND_LABELS: Record<ItemKind, string> = {
  tarefa: 'Tarefa',
  evento: 'Evento',
  lembrete: 'Lembrete',
  habito: 'Hábito',
}

/** Tipos oferecidos no formulário. */
export const FORM_KINDS: ItemKind[] = ['tarefa', 'evento', 'lembrete', 'habito']

export const REMINDER_OPTIONS: { value: number | null; label: string }[] = [
  { value: null, label: 'Sem lembrete' },
  { value: 0, label: 'Na hora' },
  { value: 10, label: '10 minutos antes' },
  { value: 30, label: '30 minutos antes' },
  { value: 60, label: '1 hora antes' },
  { value: 1440, label: '1 dia antes' },
  { value: 4320, label: '3 dias antes' },
  { value: 10080, label: '1 semana antes' },
]

const TITLE_MAX = 300

/** Id do campo no formulário, para levar o foco ao primeiro erro. */
export function fieldId(prefix: string, key: keyof ItemDraftErrors) {
  return `${prefix}-${key}`
}

function pad(n: number) {
  return String(n).padStart(2, '0')
}

export function emptyDraft(defaults: Partial<ItemDraft> = {}): ItemDraft {
  return {
    kind: 'tarefa',
    title: '',
    area: 'geral',
    notes: '',
    date: '',
    startTime: '',
    endTime: '',
    rrule: null,
    reminderMinutes: null,
    isPriority: false,
    ...defaults,
  }
}

/** Rascunho a partir de um item salvo, para editar. */
export function draftFromItem(item: Item): ItemDraft {
  return {
    kind: item.kind,
    title: item.title,
    area: item.area,
    notes: item.notes ?? '',
    date: item.date ?? '',
    startTime: item.start_time?.slice(0, 5) ?? '',
    endTime: item.end_time?.slice(0, 5) ?? '',
    rrule: item.rrule,
    reminderMinutes: item.reminder_minutes,
    isPriority: item.is_priority,
  }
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

  return emptyDraft({
    kind: entry.remind_at ? 'lembrete' : 'tarefa',
    title,
    area: entry.area ?? 'geral',
    notes,
    date,
    startTime,
    rrule: entry.rrule,
    reminderMinutes: entry.remind_at ? 0 : null,
  })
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
  if (d.kind === 'habito' && !d.rrule) errors.date ??= 'Um hábito precisa de repetição.'
  if (d.rrule && !d.date) errors.date = 'Para repetir, escolha a data de início.'
  if (d.rrule && !parseRRule(d.rrule)) errors.date = 'Essa repetição não é válida.'
  if (d.startTime && !d.date) errors.date ??= 'Escolha o dia para usar um horário.'
  if (d.endTime && !d.startTime) errors.startTime ??= 'Escolha o horário de início.'
  if (d.endTime && d.startTime && d.endTime <= d.startTime) {
    errors.endTime = 'O fim precisa ser depois do início.'
  }
  if (d.reminderMinutes !== null && !d.date) errors.reminder = 'Para lembrar, escolha o dia.'
  return errors
}

/**
 * Colunas do banco a partir do rascunho (já validado). Os lembretes
 * adicionais (ex.: o de 1 dia antes de um prazo) não aparecem no editor:
 * ficam como estão, e só saem junto quando o item fica sem data ou sem lembrete.
 */
export function draftToItemFields(d: ItemDraft): Omit<NewItem, 'id' | 'user_id'> {
  const reminder = d.date ? d.reminderMinutes : null
  return {
    kind: d.kind,
    title: d.title.trim(),
    area: d.area,
    notes: d.notes.trim() || null,
    date: d.date || null,
    start_time: d.startTime || null,
    end_time: d.endTime || null,
    rrule: d.date ? d.rrule : null,
    reminder_minutes: reminder,
    ...(reminder === null ? { extra_reminder_minutes: null } : {}),
    is_priority: d.isPriority,
  }
}
