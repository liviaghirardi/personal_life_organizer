import { Trash2 } from 'lucide-react'
import { type FormEvent, useId, useState } from 'react'
import type { ISODate } from '../../lib/dates'
import type { RecurringBill, Transaction } from '../../lib/db'
import { Dialog } from '../../ui/Dialog'
import { useToast } from '../../ui/useToast'
import { Field, field } from '../studies/Field'
import { AccountField } from './AccountField'
import {
  addMonths,
  billInstallment,
  dueDateIn,
  formatBRL,
  fromCents,
  fullDate,
  MAX_BILL_INSTALLMENTS,
  moneyInput,
  monthLabel,
  monthName,
  type MonthKey,
  monthOf,
  nextDueDate,
  parseMoney,
  shortDate,
} from './finance'
import {
  useAccountChoice,
  useBillPayments,
  useCreateBill,
  useCreateOneOffBill,
  useCreateTransaction,
  useDeleteBill,
  useUpdateBill,
  useUpdateOneOffBill,
} from './hooks'

type Draft = {
  name: string
  amount: string
  /** Conta fixa. */
  dueDay: string
  /** Gasto variável. */
  dueOn: string
  plannedOn: string
  category: string
  remindDays: string
  /** Carnê ou boleto parcelado: a conta termina na última parcela. */
  inInstallments: boolean
  installments: string
  /** Número da próxima parcela a vencer; null enquanto a pessoa não mexe. */
  installment: string | null
  /** Conta fixa cadastrada depois de paga. */
  alreadyPaid: boolean
  /** Vazio: o mesmo valor da conta. */
  paidAmount: string
  paidOn: string
}
type Errors = Partial<
  Record<
    | 'name'
    | 'amount'
    | 'dueDay'
    | 'dueOn'
    | 'installments'
    | 'installment'
    | 'paidAmount'
    | 'paidOn',
    string
  >
>

const REMIND_OPTIONS = [
  { value: '0', label: 'No dia' },
  { value: '1', label: '1 dia antes' },
  { value: '3', label: '3 dias antes' },
  { value: '7', label: '1 semana antes' },
]

function parseDueDay(text: string): number | null {
  const n = Number(text.trim())
  return Number.isInteger(n) && n >= 1 && n <= 31 ? n : null
}

/** Total e número da próxima parcela; null se algum não servir. */
function parseInstallments(d: Pick<Draft, 'installments'> & { installment: string }): {
  total: number | null
  number: number | null
} {
  const total = Number(d.installments.trim())
  const number = Number(d.installment.trim())
  const totalOk = Number.isInteger(total) && total >= 2 && total <= MAX_BILL_INSTALLMENTS
  const numberOk = Number.isInteger(number) && number >= 1 && (!totalOk || number <= total)
  return { total: totalOk ? total : null, number: numberOk ? number : null }
}

/** Mês da próxima parcela a vencer (ou do próximo vencimento, na conta sem parcelas). */
function nextMonthOf(
  bill: RecurringBill,
  startsOn: ISODate | null,
  payments: Transaction[],
  today: ISODate,
): MonthKey {
  const paid = payments.flatMap((p) =>
    p.bill_id === bill.id && p.bill_due_on ? p.bill_due_on : [],
  )
  const afterPaid = paid.length > 0 ? addMonths(monthOf(paid.sort().at(-1)!), 1) : ''
  const start = startsOn ? monthOf(startsOn) : monthOf(today)
  if (bill.last_installment) {
    const next = afterPaid > start ? afterPaid : start
    const last = monthOf(bill.last_installment)
    return next < last ? next : last
  }
  return [afterPaid, start, monthOf(today)].sort().at(-1)!
}

function validate(d: Draft & { installment: string }, oneOff: boolean): Errors {
  const errors: Errors = {}
  if (!d.name.trim()) errors.name = oneOff ? 'Dê um nome ao gasto.' : 'Dê um nome à conta.'
  if (!d.amount.trim()) errors.amount = oneOff ? 'Quanto deve ser?' : 'Quanto costuma vir?'
  else if (parseMoney(d.amount) === null) errors.amount = 'Use um valor como 49,90.'
  if (oneOff) {
    if (!d.dueOn) errors.dueOn = 'Escolha o vencimento.'
  } else if (parseDueDay(d.dueDay) === null) errors.dueDay = 'Um dia de 1 a 31.'
  if (!oneOff && d.inInstallments) {
    const { total, number } = parseInstallments(d)
    if (total === null) errors.installments = `De 2 a ${MAX_BILL_INSTALLMENTS}.`
    if (number === null) errors.installment = 'Um número até o total.'
  }
  if (d.alreadyPaid) {
    if (d.paidAmount.trim() && parseMoney(d.paidAmount) === null)
      errors.paidAmount = 'Use um valor como 49,90.'
    if (!d.paidOn) errors.paidOn = 'Escolha o dia.'
  }
  return errors
}

function isDuplicate(err: unknown) {
  return typeof err === 'object' && err !== null && (err as { code?: string }).code === '23505'
}

/** Criar ou editar uma conta fixa mensal ou um gasto variável (viram item na agenda). */
export function BillForm({
  bill,
  oneOff,
  dueOn = null,
  paid = false,
  today,
  categories,
  onClose,
}: {
  bill?: RecurringBill
  /** Gasto variável: vence uma vez só. */
  oneOff: boolean
  /** Vencimento do gasto variável, ou o primeiro da conta fixa na agenda. */
  dueOn?: ISODate | null
  /** Gasto variável já pago não muda de vencimento. */
  paid?: boolean
  today: ISODate
  categories: string[]
  onClose: () => void
}) {
  const id = useId()
  const payments = useBillPayments()
  const nextMonth = bill && !oneOff ? nextMonthOf(bill, dueOn, payments.data ?? [], today) : null
  const [draft, setDraft] = useState<Draft>(() => ({
    name: bill?.name ?? '',
    amount: bill ? moneyInput(bill.amount) : '',
    dueDay: bill?.due_day ? String(bill.due_day) : '',
    dueOn: dueOn ?? '',
    plannedOn: '',
    category: bill?.category ?? '',
    remindDays: '1',
    inInstallments: Boolean(bill?.installments),
    installments: bill?.installments ? String(bill.installments) : '',
    installment: null,
    alreadyPaid: false,
    paidAmount: '',
    paidOn: today,
  }))
  const installment =
    draft.installment ??
    String((bill && nextMonth && billInstallment(bill, nextMonth)?.number) || 1)
  const [errors, setErrors] = useState<Errors>({})
  const [serverError, setServerError] = useState<string | null>(null)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const create = useCreateBill()
  const update = useUpdateBill()
  const createOneOff = useCreateOneOffBill()
  const updateOneOff = useUpdateOneOffBill()
  const pay = useCreateTransaction()
  const account = useAccountChoice()
  const remove = useDeleteBill()
  const toast = useToast()
  const saving = [create, update, createOneOff, updateOneOff, pay].some((m) => m.isPending)

  const set = (key: keyof Draft) => (value: string) => {
    setDraft((d) => ({ ...d, [key]: value }))
    // O erro do campo some assim que ele é editado.
    setErrors((e) => (key in e ? { ...e, [key]: undefined } : e))
  }
  const a11y = (key: keyof Errors) => ({
    id: `${id}-${key}`,
    'aria-invalid': errors[key] ? true : undefined,
    'aria-describedby': errors[key] ? `${id}-${key}-error` : undefined,
  })

  const dueDay = parseDueDay(draft.dueDay)
  // Já paga, a conta começa neste mês, mesmo que o dia tenha passado.
  const nextDue = !dueDay
    ? null
    : draft.alreadyPaid
      ? dueDateIn(monthOf(today), dueDay)
      : bill?.installments && nextMonth
        ? // As parcelas seguem mês a mês: nenhuma é pulada ao mudar o dia.
          dueDateIn(nextMonth, dueDay)
        : nextDueDate(dueDay, today)

  // Todas pagas: não há próximo vencimento para mudar de dia.
  const finished = Boolean(
    bill?.last_installment &&
    payments.data?.some(
      (p) =>
        p.bill_id === bill.id &&
        p.bill_due_on &&
        monthOf(p.bill_due_on) >= monthOf(bill.last_installment!),
    ),
  )

  // O vencimento a que o número da parcela se refere, e o da última.
  const keepsDay = bill && dueDay === bill.due_day
  const stepOn =
    dueDay && nextDue ? (keepsDay && nextMonth ? dueDateIn(nextMonth, dueDay) : nextDue) : null
  const steps = parseInstallments({ ...draft, installment })
  const lastOn =
    draft.inInstallments && dueDay && stepOn && steps.total && steps.number
      ? dueDateIn(addMonths(monthOf(stepOn), steps.total - steps.number), dueDay)
      : null
  const installmentCents = parseMoney(draft.amount)

  /** A conta já existe: se o pagamento falhar, avisa em vez de criar outra. */
  async function registerPayment(created: RecurringBill, dueOn: ISODate): Promise<string> {
    try {
      await pay.mutateAsync({
        kind: 'saida',
        amount: fromCents(parseMoney(draft.paidAmount || draft.amount) ?? 0),
        description: created.name,
        category: created.category,
        occurred_on: draft.paidOn,
        bill_id: created.id,
        bill_due_on: dueOn,
        ...account.values,
      })
      return `Conta criada, com ${monthLabel(monthOf(dueOn)).split(' ')[0]} já pago.`
    } catch {
      return 'Conta criada, mas o pagamento não foi salvo. Toque em Pagar na lista.'
    }
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const found = validate({ ...draft, installment }, oneOff)
    setErrors(found)
    const first = Object.keys(found)[0]
    if (first) {
      document.getElementById(`${id}-${first}`)?.focus()
      return
    }
    setServerError(null)
    const common = {
      name: draft.name.trim(),
      amount: fromCents(parseMoney(draft.amount) ?? 0),
      category: draft.category.trim() || null,
    }
    try {
      if (oneOff) {
        const input = { ...common, dueOn: draft.dueOn }
        if (bill) {
          await updateOneOff.mutateAsync({ id: bill.id, input })
          toast.show('Gasto atualizado.')
        } else {
          await createOneOff.mutateAsync({
            ...input,
            remindDays: Number(draft.remindDays),
            plannedOn: draft.plannedOn || null,
          })
          toast.show('Gasto criado. Ele já aparece na agenda.')
        }
        onClose()
        return
      }
      if (!dueDay || !nextDue) return
      const input = {
        ...common,
        dueDay,
        installments:
          lastOn && steps.total ? { total: steps.total, last: `${monthOf(lastOn)}-01` } : null,
      }
      if (bill) {
        await update.mutateAsync({
          id: bill.id,
          input: { ...input, nextDue: dueDay !== bill.due_day ? nextDue : undefined },
        })
        toast.show('Conta atualizada.')
      } else {
        const created = await create.mutateAsync({
          ...input,
          firstDue: nextDue,
          remindDays: Number(draft.remindDays),
        })
        toast.show(
          draft.alreadyPaid
            ? await registerPayment(created, nextDue)
            : input.installments
              ? 'Conta criada. Ela fica na agenda até a última parcela.'
              : 'Conta criada. Ela já aparece na agenda todo mês.',
        )
      }
      onClose()
    } catch (err) {
      if (isDuplicate(err)) {
        setErrors({ name: 'Você já tem uma conta com esse nome.' })
        document.getElementById(`${id}-name`)?.focus()
      } else {
        setServerError('Não deu para salvar agora. Confira sua conexão e tente de novo.')
      }
    }
  }

  async function onDelete() {
    if (!bill) return
    try {
      await remove.mutateAsync(bill.id)
      toast.show(
        oneOff
          ? 'Gasto excluído.'
          : 'Conta excluída. Os pagamentos já feitos continuam nos lançamentos.',
      )
      onClose()
    } catch {
      setConfirmingDelete(false)
      setServerError('Não deu para excluir agora. Confira sua conexão e tente de novo.')
    }
  }

  return (
    <Dialog
      title={
        oneOff
          ? bill
            ? 'Editar gasto variável'
            : 'Novo gasto variável'
          : bill
            ? 'Editar conta fixa'
            : 'Nova conta fixa'
      }
      onClose={onClose}
    >
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        {oneOff && !bill && (
          <p className="text-sm text-muted">
            Para o que não aparece todo mês, como IPTU, matrícula ou um conserto.
          </p>
        )}
        <Field id={`${id}-name`} label="Nome" error={errors.name}>
          <input
            {...a11y('name')}
            data-autofocus
            value={draft.name}
            onChange={(e) => set('name')(e.target.value)}
            maxLength={200}
            placeholder={
              oneOff ? 'Ex.: IPTU, conserto do celular' : 'Ex.: Mensalidade da faculdade, Celular'
            }
            className={field}
          />
        </Field>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field
            id={`${id}-amount`}
            label={!oneOff && draft.inInstallments ? 'Valor da parcela (R$)' : 'Valor (R$)'}
            error={errors.amount}
          >
            <input
              {...a11y('amount')}
              inputMode="decimal"
              value={draft.amount}
              onChange={(e) => set('amount')(e.target.value)}
              maxLength={16}
              placeholder="0,00"
              className={field}
            />
          </Field>
          {oneOff ? (
            <Field id={`${id}-dueOn`} label="Vencimento" error={errors.dueOn}>
              <input
                {...a11y('dueOn')}
                type="date"
                value={draft.dueOn}
                onChange={(e) => set('dueOn')(e.target.value)}
                disabled={paid}
                className={field}
              />
              {paid && <p className="text-sm text-muted">Desfaça o pagamento para mudar a data.</p>}
            </Field>
          ) : (
            <Field id={`${id}-dueDay`} label="Vence todo dia" error={errors.dueDay}>
              <input
                {...a11y('dueDay')}
                aria-describedby={
                  errors.dueDay
                    ? `${id}-dueDay-error`
                    : nextDue && !finished
                      ? `${id}-dueDay-hint`
                      : undefined
                }
                inputMode="numeric"
                value={draft.dueDay}
                onChange={(e) => set('dueDay')(e.target.value)}
                disabled={finished}
                maxLength={2}
                placeholder="Ex.: 10"
                className={field}
              />
              {nextDue && !errors.dueDay && !finished && (
                <p id={`${id}-dueDay-hint`} className="text-sm text-muted">
                  {bill && dueDay === bill.due_day
                    ? `Próximo vencimento: ${shortDate(nextDue)}.`
                    : `Primeiro vencimento: ${shortDate(nextDue)}.`}
                  {dueDay && dueDay >= 29 && ' Nos meses mais curtos, no último dia.'}
                </p>
              )}
            </Field>
          )}
        </div>

        {oneOff && !bill && (
          <Field id={`${id}-plannedOn`} label="Data prevista para pagar" optional>
            <input
              id={`${id}-plannedOn`}
              type="date"
              min={today}
              value={draft.plannedOn}
              onChange={(e) => set('plannedOn')(e.target.value)}
              className={field}
            />
          </Field>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field id={`${id}-category`} label="Categoria" optional>
            <input
              id={`${id}-category`}
              list={`${id}-categories`}
              value={draft.category}
              onChange={(e) => set('category')(e.target.value)}
              maxLength={60}
              placeholder="Ex.: Contas"
              className={field}
            />
            <datalist id={`${id}-categories`}>
              {categories.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </Field>
          {!bill && (
            <Field id={`${id}-remind`} label="Lembrar">
              <select
                id={`${id}-remind`}
                value={draft.remindDays}
                onChange={(e) => set('remindDays')(e.target.value)}
                className={field}
              >
                {REMIND_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </Field>
          )}
        </div>

        {!oneOff && (
          <fieldset className="flex flex-col gap-3">
            <legend className="sr-only">Parcelamento</legend>
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={draft.inInstallments}
                onChange={(e) => {
                  const { checked } = e.target
                  setDraft((d) => ({ ...d, inInstallments: checked }))
                }}
                className="size-4 accent-plum"
              />
              É parcelada e tem fim (carnê, boleto, financiamento)
            </label>
            {draft.inInstallments && (
              <>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Field
                    id={`${id}-installments`}
                    label="Total de parcelas"
                    error={errors.installments}
                  >
                    <input
                      {...a11y('installments')}
                      inputMode="numeric"
                      value={draft.installments}
                      onChange={(e) => set('installments')(e.target.value)}
                      maxLength={3}
                      placeholder="Ex.: 10"
                      className={field}
                    />
                  </Field>
                  <Field
                    id={`${id}-installment`}
                    label={
                      stepOn
                        ? `Número da parcela de ${monthName(monthOf(stepOn))}`
                        : 'Número da próxima parcela'
                    }
                    error={errors.installment}
                  >
                    <input
                      {...a11y('installment')}
                      inputMode="numeric"
                      value={installment}
                      onChange={(e) => set('installment')(e.target.value)}
                      maxLength={3}
                      className={field}
                    />
                  </Field>
                </div>
                {lastOn && (
                  <p className="text-sm text-muted" aria-live="polite">
                    A última vence em {fullDate(lastOn)}.
                    {installmentCents &&
                      ` Total do parcelamento: ${formatBRL(fromCents(installmentCents * steps.total!))}.`}
                  </p>
                )}
                {!bill && (
                  <p className="text-sm text-muted">
                    Compra parcelada no cartão? Registre em Cartões: ela aparece aqui sozinha.
                  </p>
                )}
              </>
            )}
          </fieldset>
        )}

        {!oneOff && !bill && (
          <fieldset className="flex flex-col gap-3">
            <legend className="sr-only">Pagamento deste mês</legend>
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={draft.alreadyPaid}
                onChange={(e) => {
                  const { checked } = e.target
                  setDraft((d) => ({ ...d, alreadyPaid: checked }))
                }}
                className="size-4 accent-plum"
              />
              Já paguei a de {monthLabel(monthOf(today)).split(' ')[0]}
            </label>
            {draft.alreadyPaid && (
              <>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Field id={`${id}-paidAmount`} label="Valor pago (R$)" error={errors.paidAmount}>
                    <input
                      {...a11y('paidAmount')}
                      inputMode="decimal"
                      value={draft.paidAmount}
                      onChange={(e) => set('paidAmount')(e.target.value)}
                      maxLength={16}
                      placeholder={draft.amount || '0,00'}
                      className={field}
                    />
                  </Field>
                  <Field id={`${id}-paidOn`} label="Pago em" error={errors.paidOn}>
                    <input
                      {...a11y('paidOn')}
                      type="date"
                      value={draft.paidOn}
                      onChange={(e) => set('paidOn')(e.target.value)}
                      className={field}
                    />
                  </Field>
                </div>
                <AccountField
                  id={`${id}-account`}
                  label="Pago com"
                  choice={account}
                  date={draft.paidOn}
                />
                <p className="text-sm text-muted">O pagamento entra nas saídas do dia escolhido.</p>
              </>
            )}
          </fieldset>
        )}

        {serverError && (
          <p role="alert" className="text-sm text-plum">
            {serverError}
          </p>
        )}

        {confirmingDelete ? (
          <div
            role="group"
            aria-label="Confirmar exclusão"
            className="flex flex-col gap-3 rounded-xl border border-rose-dust/60 bg-rose-dust/10 p-3"
          >
            <p className="text-sm">
              {oneOff
                ? 'Excluir o gasto e tirá-lo da agenda?'
                : 'Excluir a conta e tirá-la da agenda?'}{' '}
              Os pagamentos já feitos continuam nos lançamentos.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmingDelete(false)}
                className="min-h-11 rounded-xl px-4 text-sm"
              >
                Manter
              </button>
              <button
                type="button"
                onClick={onDelete}
                disabled={remove.isPending}
                className="min-h-11 rounded-xl bg-plum px-4 text-sm font-medium text-on-accent hover:bg-deep-aubergine disabled:opacity-60"
              >
                {remove.isPending ? 'Excluindo…' : 'Excluir'}
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2">
            {bill ? (
              <button
                type="button"
                onClick={() => setConfirmingDelete(true)}
                className="flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm text-plum hover:bg-rose-dust/15"
              >
                <Trash2 size={16} strokeWidth={1.6} aria-hidden="true" />
                Excluir
              </button>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <button type="button" onClick={onClose} className="min-h-11 rounded-xl px-4 text-sm">
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving || (Boolean(bill?.installments) && payments.isPending)}
                className="min-h-11 rounded-xl bg-plum px-5 text-sm font-medium text-on-accent hover:bg-deep-aubergine disabled:opacity-60"
              >
                {saving ? 'Salvando…' : 'Salvar'}
              </button>
            </div>
          </div>
        )}
      </form>
    </Dialog>
  )
}
