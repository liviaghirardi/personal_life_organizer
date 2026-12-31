import type { Item, ItemArea } from '../../lib/db'
import { AREA_LABELS } from '../items/areas'
import type { Occurrence } from '../items/recurrence'

export const card = 'rounded-card border border-line bg-surface'

/** Cores de cada área nos blocos da agenda. */
export const AREA_STYLE: Record<ItemArea, string> = {
  geral: 'bg-mist-wash border-mist-line',
  agenda: 'bg-butter-wash border-butter-line',
  estudos: 'bg-lilac-wash border-lilac-line',
  financeiro: 'bg-butter-wash border-butter-line',
  saude: 'bg-sage-wash border-sage-line',
  projetos: 'bg-lilac-wash border-lilac-line',
  biblioteca: 'bg-rose-wash border-rose-dust',
  metas: 'bg-lilac-wash border-lilac-line',
  diario: 'bg-rose-wash border-rose-dust',
}
export const AREA_DOT: Record<ItemArea, string> = {
  geral: 'bg-mist-strong',
  agenda: 'bg-butter-strong',
  estudos: 'bg-soft-lilac',
  financeiro: 'bg-butter-strong',
  saude: 'bg-sage-strong',
  projetos: 'bg-orchid',
  biblioteca: 'bg-rose-dust',
  metas: 'bg-orchid',
  diario: 'bg-rose-dust',
}

export function itemLabel(o: Occurrence<Item>, time?: string) {
  return [
    o.item.title,
    time,
    o.item.area !== 'geral' ? AREA_LABELS[o.item.area] : null,
    o.item.rrule ? 'repete' : null,
    o.done ? 'feito' : null,
  ]
    .filter(Boolean)
    .join(', ')
}
