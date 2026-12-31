/**
 * Contas do Financeiro: valores em reais, mês, resumo e contas do mês.
 * Somas em centavos inteiros, para 0,1 + 0,2 dar 0,30 mesmo.
 */
import { type ISODate, makeISODate } from '../../lib/dates'
import type {
  BillPlan,
  Budget,
  CardPurchase,
  FinancialGoal,
  RecurringBill,
  RecurringBillWithItem,
  SavingsPot,
  Transaction,
  TransactionKind,
} from '../../lib/db'
import { occurrencesBetween } from '../items/recurrence'

// ------------------------------------------------------------------- dinheiro

const MAX_CENTS = 9_999_999_999_99

export const toCents = (value: number) => Math.round(value * 100)
export const fromCents = (cents: number) => cents / 100

/**
 * Lê um valor digitado: "49,90", "1.234,56", "R$ 10", "12.5".
 * Devolve centavos (> 0) ou null se não for um valor válido.
 */
export function parseMoney(text: string): number | null {
  let s = text.replace(/R\$/gi, '').replace(/\s/g, '')
  if (!s) return null
  if (s.includes(',')) {
    // Vírgula decimal: pontos são de milhar.
    if (!/^\d{1,3}(\.\d{3})*,\d{1,2}$|^\d+,\d{1,2}$/.test(s)) return null
    s = s.replace(/\./g, '').replace(',', '.')
  } else if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
    // "1.234" é mil duzentos e trinta e quatro.
    s = s.replace(/\./g, '')
  } else if (!/^\d+(\.\d{1,2})?$/.test(s)) {
    return null
  }
  const cents = Math.round(Number(s) * 100)
  return cents > 0 && cents <= MAX_CENTS ? cents : null
}

/** Saldo digitado: como parseMoney, mas aceita zero e negativo. Devolve centavos. */
export function parseBalance(text: string): number | null {
  const s = text.replace(/R\$/gi, '').replace(/\s/g, '')
  const body = s.replace(/^[-−]/, '')
  if (/^0+([.,]0{1,2})?$/.test(body)) return 0
  const cents = parseMoney(body)
  return cents === null || body === s ? cents : -cents
}

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

/** R$ 1.234,56 (espaço comum, não o espaço fixo do Intl). */
export function formatBRL(value: number): string {
  return brl.format(value).replace(/\u00a0/g, ' ')
}

/** Valor para preencher o campo ao editar: 49,9 → "49,90". */
export function moneyInput(value: number): string {
  return value.toFixed(2).replace('.', ',')
}

// ------------------------------------------------------------------- mês

/** Mês no formato AAAA-MM. */
export type MonthKey = string

export const monthOf = (date: ISODate): MonthKey => date.slice(0, 7)

export function lastDayOfMonth(year: number, month1: number): number {
  return new Date(Date.UTC(year, month1, 0)).getUTCDate()
}

export function monthBounds(month: MonthKey): { from: ISODate; to: ISODate } {
  const [y, m] = month.split('-').map(Number)
  return { from: `${month}-01`, to: `${month}-${String(lastDayOfMonth(y, m)).padStart(2, '0')}` }
}

export function addMonths(month: MonthKey, n: number): MonthKey {
  const [y, m] = month.split('-').map(Number)
  const total = y * 12 + (m - 1) + n
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`
}

const MONTHS = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
]

/** "dezembro de 2026". */
export function monthLabel(month: MonthKey): string {
  const [y, m] = month.split('-').map(Number)
  return `${MONTHS[m - 1]} de ${y}`
}

/** "dezembro". */
export const monthName = (month: MonthKey) => MONTHS[Number(month.slice(5)) - 1]!

/** "18/12". */
export function shortDate(date: ISODate): string {
  const [, m, d] = date.split('-')
  return `${d}/${m}`
}

// ------------------------------------------------------------------- resumo

export type MonthSummary = {
  income: number
  expense: number
  /** Guardado menos retirado das reservas; negativo quando saiu mais do que entrou nelas. */
  reserved: number
  /** O que sobra para o dia a dia: entradas − saídas − reservas. */
  balance: number
}

/** Como o lançamento aparece para a pessoa: reserva não é entrada nem saída. */
export type EntryType = TransactionKind | 'reserva'

export const entryType = (t: Pick<Transaction, 'kind' | 'is_reserve'>): EntryType =>
  t.is_reserve ? 'reserva' : t.kind

/** Entradas, saídas, reservas e saldo dos lançamentos com data dentro do mês. */
export function summarizeMonth(transactions: Transaction[], month: MonthKey): MonthSummary {
  let income = 0
  let expense = 0
  let reserved = 0
  for (const t of transactions) {
    if (monthOf(t.occurred_on) !== month) continue
    const cents = toCents(t.amount)
    if (t.is_reserve) reserved += t.kind === 'saida' ? cents : -cents
    else if (t.kind === 'entrada') income += cents
    else expense += cents
  }
  return {
    income: fromCents(income),
    expense: fromCents(expense),
    reserved: fromCents(reserved),
    balance: fromCents(income - expense - reserved),
  }
}

/** Lançamentos do mês, do mais recente para o mais antigo. */
export function transactionsOfMonth(transactions: Transaction[], month: MonthKey): Transaction[] {
  return transactions
    .filter((t) => monthOf(t.occurred_on) === month)
    .sort(
      (a, b) =>
        b.occurred_on.localeCompare(a.occurred_on) || b.created_at.localeCompare(a.created_at),
    )
}

// ------------------------------------------------------------------- contas

/** Vencimento no mês: dia N, ou o último dia se o mês for mais curto. */
export function dueDateIn(month: MonthKey, dueDay: number): ISODate {
  const [y, m] = month.split('-').map(Number)
  return makeISODate(y, m, Math.min(dueDay, lastDayOfMonth(y, m))) as ISODate
}

/** Primeiro vencimento a partir de hoje (inclusive). */
export function nextDueDate(dueDay: number, today: ISODate): ISODate {
  const thisMonth = dueDateIn(monthOf(today), dueDay)
  return thisMonth >= today ? thisMonth : dueDateIn(addMonths(monthOf(today), 1), dueDay)
}

// ------------------------------------------------------------------- cartão

export const MAX_INSTALLMENTS = 60

/** O que entra numa fatura: compras, e créditos que abatem (valor negativo). */
export type CardEntryKind = 'compra' | 'estorno' | 'cashback' | 'credito'
export const CARD_ENTRY_LABELS: Record<CardEntryKind, string> = {
  compra: 'Compra',
  estorno: 'Estorno',
  cashback: 'Cashback resgatado',
  credito: 'Outro crédito',
}

/** Dia do mês digitado, de 1 a 31. */
export function parseMonthDay(text: string): number | null {
  const n = Number(text.trim())
  return Number.isInteger(n) && n >= 1 && n <= 31 ? n : null
}

export const monthsBetween = (from: MonthKey, to: MonthKey) => {
  const [y1, m1] = from.split('-').map(Number)
  const [y2, m2] = to.split('-').map(Number)
  return (y2 - y1) * 12 + (m2 - m1)
}

/**
 * Mês de vencimento da fatura em que a compra entra. Do dia do fechamento em
 * diante, ela já vai para a fatura seguinte.
 */
export function invoiceMonthFor(
  date: ISODate,
  closingDay: number,
  dueDay: number | null,
): MonthKey {
  const month = monthOf(date)
  const closes = date < dueDateIn(month, closingDay) ? month : addMonths(month, 1)
  return dueDay !== null && dueDay > closingDay ? closes : addMonths(closes, 1)
}

/** Dia em que fecha a fatura que vence no mês. */
export function invoiceClosing(
  month: MonthKey,
  closingDay: number,
  dueDay: number | null,
): ISODate {
  const sameMonth = dueDay !== null && dueDay > closingDay
  return dueDateIn(sameMonth ? month : addMonths(month, -1), closingDay)
}

/**
 * Valor da parcela de número `n` (a partir de 1). Os centavos que sobram ficam
 * na primeira, como em card_invoice_total no banco.
 */
export function installmentAmount(total: number, installments: number, n: number): number {
  const cents = toCents(total)
  const each = Math.floor(cents / installments)
  return fromCents(n === 1 ? cents - each * (installments - 1) : each)
}

export type InvoiceItem = { purchase: CardPurchase; number: number; amount: number }

/** Compras e parcelas da fatura que vence no mês, da mais recente para a mais antiga. */
export function invoiceItems(
  purchases: CardPurchase[],
  cardId: string,
  month: MonthKey,
): InvoiceItem[] {
  return purchases
    .filter((p) => p.card_id === cardId)
    .map((purchase) => {
      const number = monthsBetween(monthOf(purchase.first_invoice), month) + 1
      return {
        purchase,
        number,
        amount: installmentAmount(purchase.amount, purchase.installments, number),
      }
    })
    .filter(({ purchase, number }) => number >= 1 && number <= purchase.installments)
    .sort((a, b) => b.purchase.purchased_on.localeCompare(a.purchase.purchased_on))
}

export const invoiceTotal = (purchases: CardPurchase[], cardId: string, month: MonthKey) =>
  sumMoney(invoiceItems(purchases, cardId, month).map((i) => i.amount))

/**
 * Próxima fatura quando o dia do vencimento muda: a deste mês, se ainda estiver
 * em aberto; se já foi paga, a do mês que vem.
 */
export function nextInvoiceDue(
  dueDay: number,
  today: ISODate,
  bill: RecurringBillWithItem | undefined,
  payments: Transaction[],
  purchases: CardPurchase[],
): ISODate {
  const month = monthOf(today)
  if (bill?.card_id && bill.item) {
    const isPaid = payments.some(
      (p) => p.bill_id === bill.id && p.bill_due_on && monthOf(p.bill_due_on) === month,
    )
    if (isPaid) return dueDateIn(addMonths(month, 1), dueDay)
    const { from, to } = monthBounds(month)
    const open =
      occurrencesBetween(bill.item, from, to).length > 0 &&
      invoiceTotal(purchases, bill.card_id, month) > 0
    if (open) return dueDateIn(month, dueDay)
  }
  return nextDueDate(dueDay, today)
}

// ------------------------------------------------------------------- parcelas

export const MAX_BILL_INSTALLMENTS = 480

/** Em que parcela está, e quando acaba. Número menor que 1: ainda não começou. */
export type InstallmentStep = { number: number; total: number; last: MonthKey }

/** Parcela que vence no mês numa conta parcelada; null fora do parcelamento. */
export function billInstallment(
  bill: Pick<RecurringBill, 'installments' | 'last_installment'>,
  month: MonthKey,
): InstallmentStep | null {
  if (!bill.installments || !bill.last_installment) return null
  const last = monthOf(bill.last_installment)
  const number = bill.installments - monthsBetween(month, last)
  return number >= 1 && number <= bill.installments
    ? { number, total: bill.installments, last }
    : null
}

/** A conta ainda se repete no mês? A parcelada sai da lista depois da última. */
export const billIsActive = (bill: Pick<RecurringBill, 'last_installment'>, month: MonthKey) =>
  !bill.last_installment || monthOf(bill.last_installment) >= month

export type CardInstallment = InstallmentStep & { purchase: CardPurchase; amount: number }

/** Compras parceladas no cartão que ainda não acabaram no mês, das que acabam antes às últimas. */
export function cardInstallments(purchases: CardPurchase[], month: MonthKey): CardInstallment[] {
  return purchases
    .filter((p) => p.installments > 1 && p.amount > 0)
    .map((purchase) => {
      const first = monthOf(purchase.first_invoice)
      const total = purchase.installments
      const number = monthsBetween(first, month) + 1
      const amount = installmentAmount(purchase.amount, total, Math.max(number, 1))
      return { purchase, number, total, last: addMonths(first, total - 1), amount }
    })
    .filter((i) => i.number <= i.total)
    .sort(
      (a, b) =>
        a.last.localeCompare(b.last) ||
        a.purchase.description.localeCompare(b.purchase.description, 'pt-BR'),
    )
}

/** "Parcela 3 de 10 · até julho de 2027". */
export function installmentText({ number, total, last }: InstallmentStep): string {
  if (number < 1)
    return `${total} parcelas, de ${monthLabel(addMonths(last, 1 - total))} a ${monthLabel(last)}`
  if (number === total) return `Última parcela (${number} de ${total}), em ${monthLabel(last)}`
  return `Parcela ${number} de ${total} · até ${monthLabel(last)}`
}

// ------------------------------------------------------------------- vencimentos

export type BillStatus = 'paga' | 'atrasada' | 'hoje' | 'a-vencer'

/** Um vencimento de uma conta fixa, de um gasto variável ou de uma fatura. */
export type DueBill = {
  bill: RecurringBillWithItem
  dueOn: ISODate
  /** Quando a pessoa pretende pagar, se já escolheu. */
  plannedOn: ISODate | null
  /** Valor previsto: o da conta, ou a soma das compras na fatura. */
  amount: number
  payment: Transaction | null
  status: BillStatus
}

/**
 * Vencimentos das contas em [from, to], com o pagamento e a previsão de cada um.
 * As datas vêm do item da agenda (a mesma regra que a agenda mostra).
 */
function dueBetween(
  bills: RecurringBillWithItem[],
  transactions: Transaction[],
  plans: BillPlan[],
  purchases: CardPurchase[],
  today: ISODate,
  from: ISODate,
  to: ISODate,
): DueBill[] {
  const paid = new Map<string, Transaction>()
  for (const t of transactions) {
    if (t.bill_id && t.bill_due_on) paid.set(`${t.bill_id}|${t.bill_due_on}`, t)
  }
  const planned = new Map(plans.map((p) => [`${p.bill_id}|${p.due_on}`, p.planned_on]))
  const result: DueBill[] = []
  for (const bill of bills) {
    if (!bill.item || bill.item.archived_at) continue
    for (const dueOn of occurrencesBetween(bill.item, from, to)) {
      const payment = paid.get(`${bill.id}|${dueOn}`) ?? null
      const amount = bill.card_id
        ? invoiceTotal(purchases, bill.card_id, monthOf(dueOn))
        : bill.amount
      // Fatura sem compras, ou coberta pelos créditos, não tem o que pagar.
      if (amount <= 0 && !payment) continue
      const status: BillStatus = payment
        ? 'paga'
        : dueOn < today
          ? 'atrasada'
          : dueOn === today
            ? 'hoje'
            : 'a-vencer'
      const plannedOn = planned.get(`${bill.id}|${dueOn}`) ?? null
      result.push({ bill, dueOn, plannedOn, amount, payment, status })
    }
  }
  // Na ordem em que o dinheiro deve sair: a data prevista vale mais que o vencimento.
  const when = (b: DueBill) => b.plannedOn ?? b.dueOn
  return result.sort(
    (a, b) => when(a).localeCompare(when(b)) || a.bill.name.localeCompare(b.bill.name),
  )
}

/** Contas que vencem no mês, pagas ou não. */
export function billsOfMonth(
  bills: RecurringBillWithItem[],
  transactions: Transaction[],
  month: MonthKey,
  today: ISODate,
  plans: BillPlan[] = [],
  purchases: CardPurchase[] = [],
): DueBill[] {
  const { from, to } = monthBounds(month)
  return dueBetween(bills, transactions, plans, purchases, today, from, to)
}

/** Até quantos meses atrás uma conta fixa em aberto ainda é cobrada. */
export const OVERDUE_MONTHS = 3

/**
 * O que ficou em aberto antes do mês de hoje: todos os gastos variáveis e
 * parcelas, e os vencimentos recentes das contas fixas.
 */
export function overdueBills(
  bills: RecurringBillWithItem[],
  transactions: Transaction[],
  today: ISODate,
  plans: BillPlan[] = [],
  purchases: CardPurchase[] = [],
): DueBill[] {
  const month = monthOf(today)
  const { to } = monthBounds(addMonths(month, -1))
  const recent = monthBounds(addMonths(month, -OVERDUE_MONTHS)).from
  return dueBetween(bills, transactions, plans, purchases, today, '0001-01-01', to).filter(
    (b) =>
      !b.payment &&
      (b.bill.due_day === null ||
        b.dueOn >= recent ||
        billInstallment(b.bill, monthOf(b.dueOn)) !== null),
  )
}

export function billTotals(bills: DueBill[]) {
  const paid = sumMoney(bills.map((b) => b.payment?.amount ?? 0))
  const open = sumMoney(bills.map((b) => (b.payment ? 0 : b.amount)))
  return { paid, open, total: sumMoney([paid, open]) }
}

export const BILL_STATUS_LABELS: Record<BillStatus, string> = {
  paga: 'Paga',
  atrasada: 'Em aberto',
  hoje: 'Vence hoje',
  'a-vencer': 'A vencer',
}

/** Texto curto embaixo do nome da conta. */
export function billMeta({ bill, dueOn, plannedOn, payment, status }: DueBill): string {
  const when = payment
    ? `paga em ${shortDate(payment.occurred_on)}`
    : `${status === 'atrasada' ? 'venceu' : 'vence'} ${shortDate(dueOn)}${plannedOn ? ` · pagar em ${shortDate(plannedOn)}` : ''}`
  if (bill.due_day === null) return `${when} · gasto variável`
  const step = billInstallment(bill, monthOf(dueOn))
  return step ? `${when} · parcela ${step.number} de ${step.total}` : when
}

// ------------------------------------------------------------------- orçamento

/** A partir de quanto do limite o orçamento entra em alerta. */
export const BUDGET_WARNING_RATIO = 0.8

export type BudgetLevel = 'ok' | 'perto' | 'acima'

export type BudgetUsage = {
  budget: Budget
  spent: number
  /** Quanto ainda cabe no limite; negativo quando passou. */
  remaining: number
  /** Gasto ÷ limite (1 = no limite). */
  ratio: number
  level: BudgetLevel
}

/** Mesma comparação do banco: sem espaços nas pontas e sem diferença de maiúsculas. */
export const categoryKey = (category: string) => category.trim().toLocaleLowerCase('pt-BR')

/** Nível do orçamento: abaixo de 80%, de 80% até o limite, ou acima dele. */
export function budgetLevel(spentCents: number, limitCents: number): BudgetLevel {
  if (spentCents > limitCents) return 'acima'
  if (spentCents >= limitCents * BUDGET_WARNING_RATIO) return 'perto'
  return 'ok'
}

/**
 * Quanto já foi gasto em cada categoria com orçamento no mês: soma das saídas
 * com data no mês e a mesma categoria. Entradas e reservas não contam.
 * No cartão conta a compra, parcela por parcela a partir do mês dela, e não o
 * pagamento da fatura.
 */
export function budgetUsage(
  budgets: Budget[],
  transactions: Transaction[],
  month: MonthKey,
  purchases: CardPurchase[] = [],
  /** Contas que são fatura de cartão. */
  invoiceBillIds: Set<string> = new Set(),
): BudgetUsage[] {
  const spentByCategory = new Map<string, number>()
  for (const p of purchases) {
    const number = monthsBetween(monthOf(p.purchased_on), month) + 1
    if (!p.category || number < 1 || number > p.installments) continue
    const key = categoryKey(p.category)
    const cents = toCents(installmentAmount(p.amount, p.installments, number))
    spentByCategory.set(key, (spentByCategory.get(key) ?? 0) + cents)
  }
  for (const t of transactions) {
    if (entryType(t) !== 'saida' || !t.category || monthOf(t.occurred_on) !== month) continue
    // As compras da fatura já contaram, cada uma na sua categoria.
    if (t.bill_id && invoiceBillIds.has(t.bill_id)) continue
    const key = categoryKey(t.category)
    spentByCategory.set(key, (spentByCategory.get(key) ?? 0) + toCents(t.amount))
  }
  return [...budgets]
    .sort((a, b) => a.position - b.position || a.category.localeCompare(b.category, 'pt-BR'))
    .map((budget) => {
      const limit = toCents(budget.monthly_limit)
      const spent = spentByCategory.get(categoryKey(budget.category)) ?? 0
      return {
        budget,
        spent: fromCents(spent),
        remaining: fromCents(limit - spent),
        ratio: spent / limit,
        level: budgetLevel(spent, limit),
      }
    })
}

/** Frase embaixo da barra: o que ainda cabe, ou quanto passou. */
export function budgetMeta({ remaining, level }: BudgetUsage): string {
  if (level === 'acima') return `Passou ${formatBRL(-remaining)} do limite`
  if (remaining === 0) return 'Chegou ao limite'
  return `Ainda cabem ${formatBRL(remaining)}`
}

// ------------------------------------------------------------------- metas

/** O que importa de um lançamento de reserva: de onde é e quanto. */
export type ReserveMovement = Pick<Transaction, 'goal_id' | 'pot_id' | 'kind' | 'amount'>

export type GoalProgress = {
  goal: FinancialGoal
  /** Valor inicial + aportes − resgates. */
  saved: number
  /** Quanto falta; 0 quando chegou lá. */
  remaining: number
  /** Guardado ÷ valor da meta, entre 0 e 1. */
  ratio: number
  reached: boolean
  /** Meses até a data, contando este; 0 se a data passou; null sem data. */
  monthsLeft: number | null
  /** Quanto guardar por mês para chegar na data; null sem data, com prazo vencido ou meta batida. */
  suggestedMonthly: number | null
}

/** Meses de hoje até a data, contando o mês atual e o da data; 0 se já passou. */
export function monthsUntil(today: ISODate, target: ISODate): number {
  if (target < today) return 0
  const [cy, cm] = today.split('-').map(Number)
  const [ty, tm] = target.split('-').map(Number)
  return ty * 12 + tm - (cy * 12 + cm) + 1
}

/**
 * Progresso de cada meta: aportes são saídas ligadas a ela e resgates, entradas.
 * O aporte sugerido divide o que falta pelos meses até a data, arredondando
 * para cima no centavo (guardar um pouco a mais, nunca a menos).
 */
export function goalProgress(
  goals: FinancialGoal[],
  movements: ReserveMovement[],
  today: ISODate,
): GoalProgress[] {
  const net = new Map<string, number>()
  for (const m of movements) {
    if (!m.goal_id) continue
    const cents = toCents(m.amount) * (m.kind === 'saida' ? 1 : -1)
    net.set(m.goal_id, (net.get(m.goal_id) ?? 0) + cents)
  }
  return [...goals]
    .sort((a, b) => a.position - b.position || a.name.localeCompare(b.name, 'pt-BR'))
    .map((goal) => {
      const target = toCents(goal.target_amount)
      const saved = toCents(goal.starting_amount) + (net.get(goal.id) ?? 0)
      const remaining = Math.max(target - saved, 0)
      const reached = remaining === 0
      const monthsLeft = goal.target_date ? monthsUntil(today, goal.target_date) : null
      const suggested = !reached && monthsLeft ? Math.ceil(remaining / monthsLeft) : null
      return {
        goal,
        saved: fromCents(saved),
        remaining: fromCents(remaining),
        ratio: Math.min(Math.max(saved / target, 0), 1),
        reached,
        monthsLeft,
        suggestedMonthly: suggested === null ? null : fromCents(suggested),
      }
    })
}

/** "30/06/2027". */
export function fullDate(date: ISODate): string {
  const [y, m, d] = date.split('-')
  return `${d}/${m}/${y}`
}

/** Frase embaixo da barra da meta. */
export function goalMeta(p: GoalProgress): string {
  if (p.reached) return 'Meta alcançada. Que conquista!'
  const left = `Faltam ${formatBRL(p.remaining)}`
  if (p.monthsLeft === null) return `${left}. Defina uma data para ver quanto guardar por mês.`
  if (p.monthsLeft === 0) return `${left} e a data já passou. Que tal escolher uma nova?`
  const date = p.goal.target_date as ISODate
  const amount = formatBRL(p.suggestedMonthly ?? 0)
  if (p.monthsLeft === 1) return `${left}. Guarde ${amount} até ${fullDate(date)}.`
  return `${left}. Guarde ${amount} por mês até ${monthLabel(monthOf(date))}.`
}

// ------------------------------------------------------------------- cofrinhos

export type PotBalance = {
  /** null: reservas sem cofrinho escolhido (ou de um cofrinho ou meta que foi excluído). */
  pot: SavingsPot | null
  saved: number
}

export const NO_POT_NAME = 'Sem cofrinho'

/** Quanto há em cada cofrinho; "Sem cofrinho" só aparece quando tem movimento. */
export function potBalances(pots: SavingsPot[], movements: ReserveMovement[]): PotBalance[] {
  const net = new Map<string | null, number>()
  for (const m of movements) {
    if (m.goal_id) continue
    const cents = toCents(m.amount) * (m.kind === 'saida' ? 1 : -1)
    net.set(m.pot_id, (net.get(m.pot_id) ?? 0) + cents)
  }
  const balances: PotBalance[] = [...pots]
    .sort((a, b) => a.position - b.position || a.name.localeCompare(b.name, 'pt-BR'))
    .map((pot) => ({
      pot,
      saved: fromCents(toCents(pot.starting_amount) + (net.get(pot.id) ?? 0)),
    }))
  const loose = net.get(null) ?? 0
  return loose === 0 ? balances : [...balances, { pot: null, saved: fromCents(loose) }]
}

export const sumMoney = (values: number[]) =>
  fromCents(values.reduce((total, v) => total + toCents(v), 0))

// ------------------------------------------------------------------- categorias

export const DEFAULT_CATEGORIES = [
  'Alimentação',
  'Transporte',
  'Moradia',
  'Contas',
  'Faculdade',
  'Saúde',
  'Autocuidado',
  'Lazer',
  'Compras',
]

export const INCOME_CATEGORIES = [
  'Salário',
  'Bolsa',
  'Freelance',
  'Reembolso',
  'Presente',
  'Rendimentos',
]

/** Categoria dos aportes e resgates das metas. */
export const GOAL_CATEGORY = 'Investimento'

/** Categoria das reservas de cofrinho nos lançamentos. */
export const RESERVE_CATEGORY = 'Reservas'

/** Sugestões: as já usadas primeiro, depois as padrão, sem repetir. */
export function categorySuggestions(
  used: (string | null)[],
  defaults: string[] = DEFAULT_CATEGORIES,
): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  for (const c of [...used, ...defaults]) {
    const name = c?.trim()
    if (!name || seen.has(name.toLowerCase())) continue
    seen.add(name.toLowerCase())
    result.push(name)
  }
  return result
}

export type CategoryTotal = { category: string | null; total: number; count: number }

/** Total por categoria, da maior para a menor; sem categoria fica por último. */
export function categoryTotals(transactions: Transaction[]): CategoryTotal[] {
  const groups = new Map<string, { category: string | null; cents: number; count: number }>()
  for (const t of transactions) {
    const key = t.category ? categoryKey(t.category) : ''
    const group = groups.get(key) ?? { category: t.category?.trim() || null, cents: 0, count: 0 }
    group.cents += toCents(t.amount)
    group.count++
    groups.set(key, group)
  }
  return [...groups.values()]
    .sort((a, b) => Number(!a.category) - Number(!b.category) || b.cents - a.cents)
    .map(({ category, cents, count }) => ({ category, total: fromCents(cents), count }))
}

/** Sugestões de categoria para entradas e para gastos, as já usadas primeiro. */
export type FinanceCategories = { income: string[]; expense: string[] }

export function financeCategories(
  transactions: Transaction[],
  bills: { category: string | null }[],
  budgets: { category: string }[],
): FinanceCategories {
  const used = (type: EntryType) =>
    transactions.filter((t) => entryType(t) === type).map((t) => t.category)
  return {
    income: categorySuggestions(used('entrada'), INCOME_CATEGORIES),
    expense: categorySuggestions([
      ...used('saida'),
      ...bills.map((b) => b.category),
      ...budgets.map((b) => b.category),
    ]),
  }
}

/** Nome de cada cofrinho e meta, pelo id. */
export const placeNames = (pots: SavingsPot[], goals: FinancialGoal[]) =>
  new Map([...pots, ...goals].map((p) => [p.id, p.name]))
