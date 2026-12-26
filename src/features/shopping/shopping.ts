/**
 * Lista de compras: de onde veio cada item e ingredientes de uma refeição.
 */
import type { ShoppingItem } from '../../lib/db'

export type ShoppingSource = ShoppingItem['source']

export const SOURCE_LABELS: Record<Exclude<ShoppingSource, 'avulso'>, string> = {
  skincare: 'Skincare',
  dieta: 'Dieta',
}

/** Itens pendentes na ordem em que entraram (posição, depois criação). */
export function sortPending(items: ShoppingItem[]): ShoppingItem[] {
  return [...items].sort(
    (a, b) => a.position - b.position || a.created_at.localeCompare(b.created_at),
  )
}

/**
 * Ingredientes a partir do "o que comer" da refeição:
 * "fruta, iogurte e granola" → ["fruta", "iogurte", "granola"].
 */
export function parseIngredients(text: string | null): string[] {
  if (!text) return []
  const seen = new Set<string>()
  const result: string[] = []
  for (const raw of text.split(/,|;|\n|\s+e\s+|\s+\+\s+/i)) {
    const name = raw.trim().replace(/\.$/, '').trim()
    const key = name.toLocaleLowerCase('pt-BR')
    if (!name || name.length > 200 || seen.has(key)) continue
    seen.add(key)
    result.push(name)
  }
  return result
}

/** Primeira letra maiúscula, para a lista ficar arrumada. */
export function capitalize(text: string): string {
  return text.charAt(0).toLocaleUpperCase('pt-BR') + text.slice(1)
}
