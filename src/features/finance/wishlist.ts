/**
 * Wishlist: quanto falta para cada item e em que ordem mostrar.
 * O valor guardado vem da meta ligada (se houver) ou do que foi anotado à mão.
 */
import type { WishlistItem, WishlistPriority } from '../../lib/db'
import { fromCents, toCents } from './finance'

export const PRIORITY_LABELS: Record<WishlistPriority, string> = {
  alta: 'Alta',
  media: 'Média',
  baixa: 'Baixa',
}

const PRIORITY_ORDER: Record<WishlistPriority, number> = { alta: 0, media: 1, baixa: 2 }

export type WishProgress = {
  item: WishlistItem
  saved: number
  remaining: number
  ratio: number
  ready: boolean
  /** Nome da meta de onde vem o valor guardado. */
  goalName: string | null
}

/** Os que faltam comprar, por prioridade, com o quanto falta. */
export function wishlistProgress(
  items: WishlistItem[],
  goals: { goal: { id: string; name: string }; saved: number }[],
): WishProgress[] {
  const byGoal = new Map(goals.map((g) => [g.goal.id, g]))
  return items
    .filter((i) => !i.purchased_at)
    .sort(
      (a, b) =>
        PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority] ||
        a.position - b.position ||
        a.created_at.localeCompare(b.created_at),
    )
    .map((item) => {
      const goal = item.goal_id ? byGoal.get(item.goal_id) : undefined
      const price = toCents(item.price)
      const saved = Math.max(toCents(goal ? goal.saved : item.saved_amount), 0)
      const remaining = Math.max(price - saved, 0)
      return {
        item,
        saved: fromCents(saved),
        remaining: fromCents(remaining),
        ratio: Math.min(saved / price, 1),
        ready: remaining === 0,
        goalName: goal?.goal.name ?? null,
      }
    })
}

/** Comprados, do mais recente para o mais antigo. */
export function purchasedItems(items: WishlistItem[]): WishlistItem[] {
  return items
    .filter((i) => i.purchased_at)
    .sort((a, b) => b.purchased_at!.localeCompare(a.purchased_at!))
}

/** Só links http(s); qualquer outra coisa não vira link. */
export function safeUrl(url: string | null): string | null {
  if (!url) return null
  try {
    const parsed = new URL(url.trim())
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.href : null
  } catch {
    return null
  }
}

/** "loja.com.br" para mostrar no botão do link. */
export function storeName(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

/** Completa "loja.com/x" com https:// para o formulário. */
export function normalizeUrl(text: string): string | null {
  const t = text.trim()
  if (!t) return null
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(t) ? t : `https://${t}`
  const safe = safeUrl(withScheme)
  return safe && !/\s/.test(t) && new URL(safe).hostname.includes('.') ? safe : null
}
