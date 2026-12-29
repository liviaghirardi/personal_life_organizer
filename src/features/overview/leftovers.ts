import { addDays, daysBetween, type ISODate, parseISODate, weekdayIndex } from '../../lib/dates.ts'
import type { Item, ItemCompletion } from '../../lib/db.ts'

const WEEKDAYS = ['segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado', 'domingo']

/**
 * Candidatos a "Ficou para hoje?": tarefas e lembretes de dias anteriores, sem repetição.
 * Eventos já passaram e itens que se repetem recomeçam a cada dia, então ficam de fora.
 */
export function leftoverCandidates(items: Item[], today: ISODate): Item[] {
  return items
    .filter(
      (i) =>
        !i.archived_at &&
        !i.rrule &&
        (i.kind === 'tarefa' || i.kind === 'lembrete') &&
        i.date !== null &&
        i.date < today,
    )
    .sort((a, b) => b.date!.localeCompare(a.date!) || a.title.localeCompare(b.title))
}

/** Os candidatos que ainda não foram feitos. */
export function findLeftovers(
  items: Item[],
  completions: Pick<ItemCompletion, 'item_id' | 'occurrence_date'>[],
  today: ISODate,
): Item[] {
  const done = new Set(completions.map((c) => `${c.item_id}|${c.occurrence_date}`))
  return leftoverCandidates(items, today).filter((i) => !done.has(`${i.id}|${i.date}`))
}

/** Período de conclusões necessário para conferir os candidatos. */
export function leftoverRange(candidates: Item[], today: ISODate) {
  const oldest = candidates.reduce((min, i) => (i.date! < min ? i.date! : min), today)
  return { from: oldest, to: addDays(today, -1) }
}

/** De quando o item era: "ontem", "sexta", "12/12". Sem contar atraso. */
export function fromWhen(date: ISODate, today: ISODate): string {
  const days = daysBetween(date, today)
  if (days === 1) return 'ontem'
  if (days < 7) return WEEKDAYS[weekdayIndex(date)]
  const d = parseISODate(date)
  return `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}`
}
