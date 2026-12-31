import type { ISODate } from '../../lib/dates'
import type { Book, Goal, GoalCheckin, GoalPeriod, GoalSource } from '../../lib/db'
import {
  addMonths,
  type GoalProgress,
  formatBRL,
  type MonthKey,
  monthLabel,
} from '../finance/finance'

export type GoalWithCheckins = Goal & { goal_checkins: GoalCheckin[] }

export const SOURCE_LABELS: Record<GoalSource, string> = {
  manual: 'Eu, com check-ins',
  habito: 'Um hábito',
  leitura: 'Livros lidos',
  financeiro: 'Uma meta do Financeiro',
}

/** O saldo de uma meta financeira soma a história toda, então só faz sentido no ano. */
export const sourcesFor = (period: GoalPeriod): GoalSource[] =>
  period === 'ano' ? ['manual', 'habito', 'leitura', 'financeiro'] : ['manual', 'habito', 'leitura']

/** Só as metas à mão podem ser de sim ou não. */
export const needsTarget = (source: GoalSource) => source === 'habito' || source === 'leitura'

export function periodBounds(goal: Pick<Goal, 'period' | 'period_start'>): {
  from: ISODate
  to: ISODate
} {
  const year = goal.period_start.slice(0, 4)
  if (goal.period === 'ano') return { from: `${year}-01-01`, to: `${year}-12-31` }
  const month = goal.period_start.slice(0, 7)
  const [y, m] = month.split('-').map(Number)
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate()
  return { from: `${month}-01`, to: `${month}-${last}` }
}

export const newestCheckins = (list: GoalCheckin[]) =>
  [...list].sort(
    (a, b) => b.checked_on.localeCompare(a.checked_on) || b.created_at.localeCompare(a.created_at),
  )

const byPosition = (a: Goal, b: Goal) =>
  a.position - b.position || a.created_at.localeCompare(b.created_at)

export const yearGoals = (goals: GoalWithCheckins[]) =>
  goals.filter((g) => g.period === 'ano').sort(byPosition)

export const monthGoals = (goals: GoalWithCheckins[], month: MonthKey) =>
  goals.filter((g) => g.period === 'mes' && g.period_start.startsWith(month)).sort(byPosition)

export const childrenOf = (goals: GoalWithCheckins[], id: string) =>
  goals
    .filter((g) => g.parent_id === id)
    .sort((a, b) => a.period_start.localeCompare(b.period_start) || byPosition(a, b))

export const nextPosition = (goals: Goal[]) =>
  goals.reduce((max, g) => Math.max(max, g.position + 1), 0)

// ------------------------------------------------------------------- progresso

export type GoalState = {
  reached: boolean
  /** null = ainda não dá para saber (carregando, com PIN, sem ligação). */
  percent: number | null
  /** Frase embaixo do título. */
  text: string
}

/** O que vem de fora das metas; undefined = ainda não chegou. */
export type Sources = {
  books?: Book[]
  /** Vezes feitas no período, por meta. */
  habitCounts?: Record<string, number>
  finances?: GoalProgress[]
  /** O Financeiro está fechado com PIN. */
  financeLocked: boolean
}

const number = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 })
export const formatNumber = (n: number) => number.format(n)

function counted(done: number, target: number, unit: string): GoalState {
  const reached = done >= target
  return {
    reached,
    // 100% só quando chegou lá.
    percent: reached ? 100 : Math.max(0, Math.floor((done / target) * 100)),
    text: `${formatNumber(done)} de ${formatNumber(target)}${unit && ` ${unit}`}`,
  }
}

const unknown = (text: string): GoalState => ({ reached: false, percent: null, text })

export function goalState(
  goal: GoalWithCheckins,
  sources: Sources,
  /** Metas do mês ligadas a esta, já com o estado. */
  children: GoalState[] = [],
): GoalState {
  const target = goal.target_value

  if (goal.source === 'financeiro') {
    if (sources.financeLocked) return unknown('Abra o Financeiro com seu PIN para ver')
    if (!goal.financial_goal_id) return unknown('A meta do Financeiro foi excluída')
    if (!sources.finances) return unknown('Carregando…')
    const linked = sources.finances.find((p) => p.goal.id === goal.financial_goal_id)
    if (!linked) return unknown('A meta do Financeiro foi arquivada')
    return {
      reached: linked.reached,
      percent: linked.reached ? 100 : Math.floor(linked.ratio * 100),
      text: `${formatBRL(linked.saved)} de ${formatBRL(linked.goal.target_amount)}`,
    }
  }
  if (goal.source === 'habito' && target) {
    if (!goal.habit_item_id) return unknown('O hábito foi excluído')
    const done = sources.habitCounts?.[goal.id]
    if (done === undefined) return unknown('Carregando…')
    return counted(done, target, target === 1 ? 'vez' : 'vezes')
  }
  if (goal.source === 'leitura' && target) {
    if (!sources.books) return unknown('Carregando…')
    const { from, to } = periodBounds(goal)
    const done = sources.books.filter(
      (b) => b.finished_on && b.finished_on >= from && b.finished_on <= to,
    ).length
    return counted(done, target, target === 1 ? 'livro' : 'livros')
  }
  if (target) {
    const last = newestCheckins(goal.goal_checkins).find((c) => c.value !== null)
    return counted(last?.value ?? 0, target, goal.unit ?? '')
  }

  if (goal.achieved_on) return { reached: true, percent: 100, text: 'Alcançada' }
  if (children.length > 0) {
    const done = children.filter((c) => c.reached).length
    return {
      reached: false,
      percent: Math.floor((done / children.length) * 100),
      text: `${done} de ${children.length} ${children.length === 1 ? 'meta do mês' : 'metas do mês'}`,
    }
  }
  return { reached: false, percent: 0, text: 'Em andamento' }
}

/** Estado de todas as metas do ano; as do mês primeiro, porque as do ano somam as delas. */
export function goalStates(goals: GoalWithCheckins[], sources: Sources): Map<string, GoalState> {
  const states = new Map<string, GoalState>()
  for (const g of goals) if (g.period === 'mes') states.set(g.id, goalState(g, sources))
  for (const g of goals) {
    if (g.period !== 'ano') continue
    const children = childrenOf(goals, g.id).flatMap((c) => states.get(c.id) ?? [])
    states.set(g.id, goalState(g, sources, children))
  }
  return states
}

/** O check-in que faz a meta com número chegar lá; false se ela já tinha chegado. */
export function reachesTarget(
  goal: GoalWithCheckins,
  checkin: Pick<GoalCheckin, 'checked_on' | 'value'>,
): boolean {
  if (goal.source !== 'manual' || !goal.target_value) return false
  const added = { ...checkin, created_at: new Date().toISOString() } as GoalCheckin
  const after = { ...goal, goal_checkins: [...goal.goal_checkins, added] }
  const reached = (g: GoalWithCheckins) => goalState(g, { financeLocked: false }).reached
  return !reached(goal) && reached(after)
}

/** Metas à mão, sem número: marcadas como feitas numa caixinha. */
export const isYesNo = (goal: Goal) => goal.source === 'manual' && !goal.target_value

/** "2 alcançadas · 3 em andamento". */
export function countText(states: GoalState[]): string {
  const reached = states.filter((s) => s.reached).length
  const open = states.length - reached
  return [
    reached && `${reached} ${reached === 1 ? 'alcançada' : 'alcançadas'}`,
    open && `${open} em andamento`,
  ]
    .filter(Boolean)
    .join(' · ')
}

// ------------------------------------------------------------------- período

/** Mês da tela, vindo do endereço; o atual quando não há ou não faz sentido. */
export const parseMonth = (text: string | null, today: ISODate): MonthKey =>
  text && /^20\d{2}-(0[1-9]|1[0-2])$/.test(text) ? text : today.slice(0, 7)

export const monthsOf = (month: MonthKey): MonthKey[] =>
  Array.from({ length: 12 }, (_, i) => addMonths(`${month.slice(0, 4)}-01`, i))

/** "Março". */
export function monthName(month: MonthKey): string {
  const name = monthLabel(month).split(' ')[0]!
  return name.charAt(0).toUpperCase() + name.slice(1)
}

/** "26,5" ou "26.5"; null se não for um número de 0 para cima. */
export function parseNumber(text: string): number | null {
  const clean = text.trim()
  if (!/^\d{1,9}([.,]\d{1,2})?$/.test(clean)) return null
  return Number(clean.replace(',', '.'))
}
