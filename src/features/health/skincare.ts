/**
 * Contas do skincare: rotinas do dia, validade efetiva e alertas dos produtos.
 */
import { daysBetween, type ISODate } from '../../lib/dates'
import type { ShoppingItem, SkincareCheck, SkincareProduct, SkincareStep } from '../../lib/db'
import { addMonthsToDate } from './doctors'

export type Routine = SkincareStep['routine']

export const ROUTINE_LABELS: Record<Routine, string> = { manha: 'Manhã', noite: 'Noite' }

/** Validade que a pessoa avisa: a partir de quantos dias antes. */
export const EXPIRY_WARNING_DAYS = 30

export type DayStep = { step: SkincareStep; done: boolean }

/** Passos da rotina em ordem, com o que já foi feito no dia. */
export function stepsOfRoutine(
  steps: SkincareStep[],
  checks: SkincareCheck[],
  routine: Routine,
  day: ISODate,
): DayStep[] {
  const done = new Set(checks.filter((c) => c.day === day).map((c) => c.step_id))
  return steps
    .filter((s) => s.routine === routine)
    .sort((a, b) => a.position - b.position || a.name.localeCompare(b.name, 'pt-BR'))
    .map((step) => ({ step, done: done.has(step.id) }))
}

/**
 * Validade efetiva: a mais cedo entre a data impressa e a abertura + o prazo
 * depois de aberto. Null se não dá para saber.
 */
export function effectiveExpiry(
  p: Pick<SkincareProduct, 'expires_on' | 'opened_on' | 'pao_months'>,
): ISODate | null {
  const afterOpening =
    p.opened_on && p.pao_months ? addMonthsToDate(p.opened_on, p.pao_months) : null
  if (p.expires_on && afterOpening) return p.expires_on < afterOpening ? p.expires_on : afterOpening
  return p.expires_on ?? afterOpening
}

export type ProductAlert = 'vencido' | 'vencendo' | 'acabando'

export type ProductSummary = {
  product: SkincareProduct
  expiry: ISODate | null
  /** Dias até vencer (negativo se já venceu). */
  daysLeft: number | null
  alerts: ProductAlert[]
  /** Item pendente na lista de compras, se já foi para lá. */
  shopping: ShoppingItem | null
}

export function summarizeProduct(
  product: SkincareProduct,
  today: ISODate,
  shopping: ShoppingItem[] = [],
): ProductSummary {
  const expiry = effectiveExpiry(product)
  const daysLeft = expiry ? daysBetween(today, expiry) : null
  const alerts: ProductAlert[] = []
  if (daysLeft !== null && daysLeft < 0) alerts.push('vencido')
  else if (daysLeft !== null && daysLeft <= EXPIRY_WARNING_DAYS) alerts.push('vencendo')
  if (product.running_low) alerts.push('acabando')
  return {
    product,
    expiry,
    daysLeft,
    alerts,
    shopping:
      shopping.find((s) => s.skincare_product_id === product.id && s.checked_at === null) ?? null,
  }
}

const SEVERITY: Record<ProductAlert, number> = { vencido: 0, vencendo: 1, acabando: 2 }

/** Produtos em uso, com alerta primeiro (vencido, vencendo, acabando), depois pela validade. */
export function productsInUse(
  products: SkincareProduct[],
  today: ISODate,
  shopping: ShoppingItem[] = [],
): ProductSummary[] {
  const rank = (s: ProductSummary) => (s.alerts.length ? SEVERITY[s.alerts[0]] : 3)
  return products
    .filter((p) => p.finished_on === null)
    .map((p) => summarizeProduct(p, today, shopping))
    .sort(
      (a, b) =>
        rank(a) - rank(b) ||
        (a.expiry ?? '9999').localeCompare(b.expiry ?? '9999') ||
        a.product.name.localeCompare(b.product.name, 'pt-BR'),
    )
}

/** "Vence em 12 dias", "Venceu há 3 dias", "Vence hoje" ou "Vence em 01/04/2027". */
export function expiryLabel(s: ProductSummary, fullDate: (d: ISODate) => string): string | null {
  if (s.expiry === null || s.daysLeft === null) return null
  if (s.daysLeft < 0) {
    const n = -s.daysLeft
    return `Venceu há ${n} ${n === 1 ? 'dia' : 'dias'}`
  }
  if (s.daysLeft === 0) return 'Vence hoje'
  if (s.daysLeft <= EXPIRY_WARNING_DAYS)
    return `Vence em ${s.daysLeft} ${s.daysLeft === 1 ? 'dia' : 'dias'}`
  return `Vence em ${fullDate(s.expiry)}`
}

/** Nome do item na lista de compras: "Protetor solar (Marca X)". */
export function shoppingName(p: Pick<SkincareProduct, 'name' | 'brand'>): string {
  return p.brand ? `${p.name} (${p.brand})` : p.name
}
