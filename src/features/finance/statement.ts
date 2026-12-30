/**
 * O que cada linha do extrato vira: lançamento comum, dinheiro do cofrinho,
 * pagamento da fatura ou transferência entre as contas da própria pessoa.
 * Também reconhece o que já está registrado e o que foi registrado errado.
 */
import { addDays, daysBetween, type ISODate, todayISO } from '../../lib/dates'
import type {
  AccountTransfer,
  BankAccount,
  CardPurchase,
  RecurringBillWithItem,
  SavingsPot,
  Transaction,
} from '../../lib/db'
import { duplicateKey, norm, type PreviewRow } from './csvImport'
import {
  addMonths,
  dueDateIn,
  formatBRL,
  fromCents,
  invoiceTotal,
  monthLabel,
  monthOf,
  nextDueDate,
  type PotBalance,
  RESERVE_CATEGORY,
  toCents,
} from './finance'

export type RowType = 'lancamento' | 'reserva' | 'fatura' | 'transferencia'

/**
 * `choice` é a segunda escolha da linha: o cofrinho (id, "novo:Nome" ou vazio
 * para nenhum), a fatura ("conta|vencimento") ou a outra conta (id ou "fora").
 */
export type Target = { type: RowType; choice: string }

/** Outra conta da pessoa que ela não tem no LUNÉ. */
export const OUTSIDE = 'fora'
const NEW_POT = 'novo:'

export type StatementContext = {
  /** Conta do extrato; vazio se não escolhida. */
  accountId: string
  ownName: string
  accounts: BankAccount[]
  pots: SavingsPot[]
  bills: RecurringBillWithItem[]
  payments: Transaction[]
  purchases: CardPurchase[]
  /** O que já está registrado perto das datas do extrato. */
  existing: Transaction[]
  transfers: AccountTransfer[]
}

export type StatementStatus = PreviewRow['status'] | 'corrigir' | 'pendente'

export type StatementRow = Omit<PreviewRow, 'status'> & {
  status: StatementStatus
  externalId: string | null
  target: Target
  /** Lançamento comum que esta linha substitui. */
  replaces: Transaction | null
  /** false: só tira o repetido, porque o certo já está registrado. */
  insert: boolean
  /** Explica o que foi encontrado. */
  note?: string
}

type Movement = NonNullable<PreviewRow['transaction']>

/** Folga entre a data do extrato e a que a pessoa registrou. */
const TRANSFER_DAYS = 3
const INVOICE_DAYS = 5
export const MATCH_DAYS = Math.max(TRANSFER_DAYS, INVOICE_DAYS)

// ------------------------------------------------------------------- textos

const words = (text: string) => ` ${norm(text).replace(/[^a-z0-9]+/g, ' ')} `

/** Como cada banco se chama nos extratos. */
const BANKS = [
  / nubank | nu pagamentos | nu financeira | nu /,
  / mercado ?pago /,
  / bradesco /,
  / itau /,
  / santander /,
  / caixa | cef /,
  / banco inter | inter /,
  / banco do brasil | bb /,
  / picpay /,
  / c6 /,
  / neon /,
  / next /,
]

const sameBank = (a: string, b: string) => {
  const [x, y] = [words(a), words(b)]
  return BANKS.some((bank) => bank.test(x) && bank.test(y))
}

const mentions = (text: string, account: BankAccount) =>
  words(text).includes(words(account.name)) || sameBank(account.name, text)

/** A conta de que o texto fala, se for uma só. */
export function accountIn(text: string, accounts: BankAccount[]): string {
  const found = accounts.filter((a) => mentions(text, a))
  return found.length === 1 ? found[0].id : ''
}

const LINKING = new Set(['de', 'da', 'do', 'das', 'dos', 'e'])

/** O nome da pessoa está todo no texto? Um nome só não basta: seria palpite. */
export function isOwnName(text: string, ownName: string): boolean {
  const name = words(ownName)
    .split(' ')
    .filter((w) => w.length > 1 && !LINKING.has(w))
  if (name.length < 2) return false
  const inText = new Set(words(text).split(' '))
  return name.every((w) => inText.has(w))
}

/** Coluna com o número da operação, pelo nome do cabeçalho. */
export function externalIdColumn(rows: string[][], header: boolean): number | null {
  if (!header) return null
  const i = rows[0].findIndex((name) =>
    /^identificador|^id$|^id d[ae] |^codigo da (operacao|transacao)|^fitid$/.test(norm(name)),
  )
  return i < 0 ? null : i
}

// ------------------------------------------------------------------- palpites

const POT =
  /^dinheiro (?:reservado|guardado|retirado|resgatado)\b\s*(?:(?:em|no|na|do|da|de|para)\s+)?/i
const INVESTED = /^ (aplicacao|resgate) .*(rdb|cdb|caixinha|cofrinho|poupanca) /
const INVOICE = / (pagamento|pgto|pag) (da |de |do )?(fatura|cartao) | fatura (do |de )?cartao /
const TRANSFER = / (transferencia|transf|pix|ted|doc|tef) /

function potChoice(description: string, pots: SavingsPot[]): string {
  if (!POT.test(description)) return ''
  const name = description.replace(POT, '').trim().slice(0, 60)
  if (!name) return ''
  return pots.find((p) => norm(p.name) === norm(name))?.id ?? NEW_POT + name
}

type Invoice = RecurringBillWithItem & { card_id: string; due_day: number }

const cardBills = (ctx: StatementContext) =>
  ctx.bills.filter((b): b is Invoice => b.card_id !== null && b.due_day !== null)
const invoiceKey = (billId: string, dueOn: string) => `${billId}|${dueOn}`

type InvoiceOption = { value: string; label: string; cents: number; dueOn: ISODate }

/** Faturas que esse pagamento pode ser: as que vencem por perto. */
function invoicesNear(date: ISODate, ctx: StatementContext): InvoiceOption[] {
  return cardBills(ctx).flatMap((bill) =>
    [-1, 0, 1, 2].map((n) => {
      const month = addMonths(monthOf(date), n)
      const total = invoiceTotal(ctx.purchases, bill.card_id, month)
      const dueOn = dueDateIn(month, bill.due_day)
      return {
        value: invoiceKey(bill.id, dueOn),
        label: [bill.name, monthLabel(month), total > 0 ? formatBRL(total) : null]
          .filter(Boolean)
          .join(' · '),
        cents: toCents(total),
        dueOn,
      }
    }),
  )
}

function invoiceChoice(t: Movement, ctx: StatementContext): string {
  const paid = new Set(ctx.payments.map((p) => invoiceKey(p.bill_id!, p.bill_due_on!)))
  const distance = (o: InvoiceOption) => Math.abs(daysBetween(t.occurred_on, o.dueOn))
  const [exact] = invoicesNear(t.occurred_on, ctx)
    .filter((o) => o.cents === toCents(t.amount) && !paid.has(o.value))
    .sort((a, b) => distance(a) - distance(b))
  if (exact) return exact.value
  const cards = cardBills(ctx)
  const account = ctx.accounts.find((a) => a.id === ctx.accountId)
  const ofBank = account ? cards.filter((b) => sameBank(b.name, account.name)) : []
  const bill = ofBank.length === 1 ? ofBank[0] : cards.length === 1 ? cards[0] : null
  return bill ? invoiceKey(bill.id, nextDueDate(bill.due_day, t.occurred_on)) : ''
}

/** Segunda escolha mais provável para o tipo; vazio quando seria só um chute. */
export function defaultChoice(type: RowType, t: Movement, ctx: StatementContext): string {
  if (type === 'reserva') return potChoice(t.description, ctx.pots)
  if (type === 'fatura') return invoiceChoice(t, ctx)
  if (type === 'transferencia')
    return accountIn(
      t.description,
      ctx.accounts.filter((a) => a.id !== ctx.accountId),
    )
  return ''
}

/** Tipos possíveis para a linha: só o que dá para registrar. */
export function typesFor(t: Movement, ctx: StatementContext): RowType[] {
  const types: RowType[] = ['lancamento', 'reserva']
  if (t.kind === 'saida' && cardBills(ctx).length > 0) types.push('fatura')
  if (ctx.accounts.length > 0) types.push('transferencia')
  return types
}

export function suggestTarget(t: Movement, ctx: StatementContext): Target {
  const text = words(t.description)
  const possible = typesFor(t, ctx)
  let type: RowType = 'lancamento'
  if (POT.test(t.description) || INVESTED.test(text)) type = 'reserva'
  else if (INVOICE.test(text)) type = 'fatura'
  else if (TRANSFER.test(text) && isOwnName(t.description, ctx.ownName)) type = 'transferencia'
  if (!possible.includes(type)) type = 'lancamento'
  return { type, choice: defaultChoice(type, t, ctx) }
}

export type Option = { value: string; label: string }

/** Opções da segunda escolha da linha. */
export function choicesFor(row: StatementRow, ctx: StatementContext): Option[] {
  const t = row.transaction
  const { type, choice } = row.target
  if (!t || type === 'lancamento') return []
  if (type === 'reserva') {
    const fresh = new Set([potChoice(t.description, ctx.pots), choice])
    return [
      ...ctx.pots.map((p) => ({ value: p.id, label: p.name })),
      ...[...fresh]
        .filter((c) => c.startsWith(NEW_POT))
        .map((c) => ({ value: c, label: `Criar "${c.slice(NEW_POT.length)}"` })),
      { value: '', label: 'Sem cofrinho' },
    ]
  }
  if (type === 'fatura')
    return [{ value: '', label: 'Escolha a fatura' }, ...invoicesNear(t.occurred_on, ctx)]
  return [
    { value: '', label: 'Escolha a outra conta' },
    ...ctx.accounts
      .filter((a) => a.id !== ctx.accountId)
      .map((a) => ({ value: a.id, label: a.name })),
    { value: OUTSIDE, label: 'Conta minha fora do LUNÉ' },
  ]
}

// ------------------------------------------------------------------- conferência

const isPlain = (t: Transaction) => !t.is_reserve && !t.bill_id
const signature = (t: { kind: string; amount: number }) => `${t.kind}|${toCents(t.amount)}`
/** Números de operação diferentes: não é a mesma linha, por mais parecida que seja. */
const otherOperation = (a: string | null, b: string | null) => a !== null && b !== null && a !== b

function near(a: ISODate, b: ISODate, days: number) {
  return Math.abs(daysBetween(a, b)) <= days
}

/**
 * Confere cada linha com o que já está registrado. Um registro só cobre uma
 * linha: dois cafés iguais no mesmo dia continuam sendo dois.
 */
export function reviewStatement(
  preview: PreviewRow[],
  externalId: (line: number) => string | null,
  ctx: StatementContext,
  changed: ReadonlyMap<number, Target> = new Map(),
): StatementRow[] {
  const bySignature = new Map<string, Transaction[]>()
  for (const t of ctx.existing) {
    const list = bySignature.get(signature(t))
    if (list) list.push(t)
    else bySignature.set(signature(t), [t])
  }
  const used = new Set<string>()
  const take = (t: Movement, test: (e: Transaction) => boolean): Transaction | null => {
    const found = bySignature.get(signature(t))?.find((e) => !used.has(e.id) && test(e)) ?? null
    if (found) used.add(found.id)
    return found
  }
  /** O lado da transferência que é a conta deste extrato. */
  const ownSide = (x: AccountTransfer, t: Movement) =>
    t.kind === 'saida'
      ? { account: x.from_account_id, id: x.from_external_id, other: x.to_account_id }
      : { account: x.to_account_id, id: x.to_external_id, other: x.from_account_id }
  const takeTransfer = (
    t: Movement,
    test: (side: ReturnType<typeof ownSide>, x: AccountTransfer) => boolean,
  ) => {
    const found = ctx.transfers.find(
      (x) => !used.has(x.id) && toCents(x.amount) === toCents(t.amount) && test(ownSide(x, t), x),
    )
    if (found) used.add(found.id)
    return found !== undefined
  }

  // O número da operação é a prova mais forte: resolve antes das parecidas.
  const known = new Map<number, Transaction | 'transferencia'>()
  for (const { line, transaction: t } of preview) {
    const id = t && externalId(line)
    if (!id) continue
    const match = take(t, (e) => e.external_id === id)
    if (match) known.set(line, match)
    else if (takeTransfer(t, (side) => side.id === id)) known.set(line, 'transferencia')
  }

  const taken = new Set(ctx.payments.map((p) => invoiceKey(p.bill_id!, p.bill_due_on!)))
  const cards = new Set(cardBills(ctx).map((b) => b.id))

  const problemOf = ({ type, choice }: Target): string | undefined => {
    if (type === 'transferencia') {
      if (!ctx.accountId) return 'Escolha a conta deste extrato'
      if (!choice || choice === ctx.accountId) return 'Escolha a outra conta'
    }
    if (type === 'fatura') {
      if (!choice) return 'Escolha a fatura'
      if (taken.has(choice)) return 'Essa fatura já tem um pagamento. Escolha outra'
    }
    return undefined
  }

  return preview.map((row): StatementRow => {
    const id = externalId(row.line)
    const plain: Target = { type: 'lancamento', choice: '' }
    const base = { ...row, externalId: id, target: plain, replaces: null, insert: true }
    const t = row.transaction
    if (!t) return base
    const choseNow = changed.get(row.line)
    const target = choseNow ?? suggestTarget(t, ctx)

    const finish = (
      status: StatementStatus,
      extra: Partial<Pick<StatementRow, 'replaces' | 'insert' | 'note' | 'target'>> = {},
    ): StatementRow => {
      const result = { ...base, target, ...extra, status }
      const problem = result.insert ? problemOf(result.target) : undefined
      if (status !== 'duplicado' && result.insert) {
        if (problem) return { ...result, status: 'pendente', problem }
        if (result.target.type === 'fatura') taken.add(result.target.choice)
      }
      return { ...result, problem }
    }

    const match = known.get(row.line)
    if (match) {
      // Já veio de um extrato: a escolha feita na época vale, a não ser que mude agora.
      if (match !== 'transferencia' && isPlain(match)) {
        return choseNow && choseNow.type !== 'lancamento'
          ? finish('corrigir', { replaces: match })
          : finish('duplicado', { target: plain })
      }
      return finish('duplicado')
    }

    const comparable = (e: Transaction) => !otherOperation(e.external_id, id)
    const key = duplicateKey(t)
    const same = (e: Transaction) => comparable(e) && duplicateKey(e) === key

    if (target.type === 'lancamento') {
      if (take(t, (e) => isPlain(e) && same(e)) || take(t, same)) return finish('duplicado')
      const bill = take(
        t,
        (e) =>
          comparable(e) && e.bill_id !== null && near(e.occurred_on, t.occurred_on, TRANSFER_DAYS),
      )
      return bill
        ? finish('duplicado', { note: `Igual ao pagamento de ${bill.description}` })
        : finish('novo')
    }

    const wrong = take(t, (e) => isPlain(e) && same(e))
    let right = false
    if (target.type === 'reserva')
      right =
        take(t, (e) => comparable(e) && e.is_reserve && e.occurred_on === t.occurred_on) !== null
    else if (target.type === 'fatura')
      right =
        take(
          t,
          (e) =>
            comparable(e) &&
            e.bill_id !== null &&
            cards.has(e.bill_id) &&
            (!choseNow?.choice || choseNow.choice === invoiceKey(e.bill_id, e.bill_due_on!)) &&
            near(e.occurred_on, t.occurred_on, INVOICE_DAYS),
        ) !== null
    else
      right = takeTransfer(
        t,
        (side, x) =>
          !otherOperation(side.id, id) &&
          (side.account === null || side.account === ctx.accountId) &&
          (!target.choice || side.other === null || side.other === target.choice) &&
          near(x.occurred_on, t.occurred_on, TRANSFER_DAYS),
      )
    if (wrong && right)
      return finish('corrigir', {
        replaces: wrong,
        insert: false,
        note: 'O certo já está registrado: só tira o lançamento repetido',
      })
    if (wrong) return finish('corrigir', { replaces: wrong })
    return right ? finish('duplicado') : finish('novo')
  })
}

// ------------------------------------------------------------------- salvar

/** Uma linha como a função import_statement do banco espera. */
export type StatementInput = {
  type: RowType
  kind: Movement['kind']
  amount: number
  description: string
  category: string | null
  occurred_on: ISODate
  notes: string | null
  external_id: string | null
  pot_id?: string
  pot_name?: string
  settled?: boolean
  bill_id?: string
  bill_due_on?: ISODate
  other_account_id?: string | null
}

/** O movimento é de antes do cofrinho no LUNÉ? Então o valor inicial já o inclui. */
const isSettled = (pot: SavingsPot | undefined, date: ISODate) =>
  pot !== undefined && date < todayISO(new Date(pot.created_at))

export function toInput(row: StatementRow, ctx: StatementContext): StatementInput {
  const t = row.transaction!
  const { type, choice } = row.target
  const base: StatementInput = {
    type,
    kind: t.kind,
    amount: t.amount,
    description: t.description,
    category: t.category ?? null,
    occurred_on: t.occurred_on,
    notes: row.replaces?.notes ?? null,
    external_id: row.externalId,
  }
  if (type === 'reserva') {
    const pot = ctx.pots.find((p) => p.id === choice)
    return {
      ...base,
      category: RESERVE_CATEGORY,
      settled: isSettled(pot, t.occurred_on),
      ...(pot && { pot_id: pot.id }),
      ...(choice.startsWith(NEW_POT) && { pot_name: choice.slice(NEW_POT.length) }),
    }
  }
  if (type === 'fatura') {
    const [billId, dueOn] = choice.split('|')
    const bill = ctx.bills.find((b) => b.id === billId)
    return {
      ...base,
      category: bill?.category ?? 'Cartão de crédito',
      bill_id: billId,
      bill_due_on: dueOn,
    }
  }
  if (type === 'transferencia')
    return { ...base, other_account_id: choice === OUTSIDE ? null : choice }
  return {
    ...base,
    category:
      base.category ??
      (t.kind === 'entrada' && / rendimentos? /.test(words(t.description)) ? 'Rendimentos' : null),
  }
}

export type PotChange = { name: string; before: number | null; after: number }

/** Saldo de cada cofrinho antes e depois; `before` nulo quando ele será criado. */
export function potChanges(
  rows: StatementRow[],
  ctx: StatementContext,
  balances: PotBalance[],
): PotChange[] {
  const net = new Map<string, { all: number; settled: number; name: string }>()
  for (const row of rows) {
    if (row.target.type !== 'reserva' || !row.insert) continue
    const input = toInput(row, ctx)
    const name = input.pot_name ?? ''
    const key = input.pot_id ?? (name && NEW_POT + name.toLowerCase())
    const sum = net.get(key) ?? { all: 0, settled: 0, name }
    const cents = toCents(input.amount) * (input.kind === 'saida' ? 1 : -1)
    sum.all += cents
    if (input.settled) sum.settled += cents
    net.set(key, sum)
  }
  return [...net].map(([key, sum]) => {
    if (key.startsWith(NEW_POT))
      return {
        name: sum.name,
        before: null,
        after: fromCents(Math.max(0, -sum.all) + sum.all),
      }
    const found = balances.find((b) => (b.pot?.id ?? '') === key)
    const before = toCents(found?.saved ?? 0)
    const start = toCents(found?.pot?.starting_amount ?? 0)
    const newStart = Math.max(0, start - sum.settled)
    return {
      name: found?.pot?.name ?? 'Sem cofrinho',
      before: fromCents(before),
      after: fromCents(before + sum.all + newStart - start),
    }
  })
}

/** Período a buscar: o do extrato, com folga para datas registradas um pouco diferentes. */
export const searchRange = (range: { from: ISODate; to: ISODate }) => ({
  from: addDays(range.from, -MATCH_DAYS),
  to: addDays(range.to, MATCH_DAYS),
})
