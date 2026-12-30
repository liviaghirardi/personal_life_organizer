import { useId, useMemo, useState } from 'react'
import { useAuth } from '../../lib/auth'
import { todayISO } from '../../lib/dates'
import { Dialog } from '../../ui/Dialog'
import { useToast } from '../../ui/useToast'
import { Field, field } from '../studies/Field'
import { AccountField } from './AccountField'
import { ColumnFields, CsvPicker } from './CsvParts'
import {
  buildPreview,
  type ColumnMap,
  dateRange,
  guessColumns,
  hasHeader,
  MAX_ROWS,
  readCsv,
} from './csvImport'
import { addMonths, formatBRL, monthOf, potBalances, shortDate } from './finance'
import {
  useAccountChoice,
  useBillPayments,
  useBills,
  useCardPurchasesFrom,
  useExistingMovements,
  useImportStatement,
  usePots,
  useReserveMovements,
} from './hooks'
import {
  accountIn,
  choicesFor,
  defaultChoice,
  externalIdColumn,
  potChanges,
  reviewStatement,
  type RowType,
  searchRange,
  type StatementContext,
  type StatementRow,
  type StatementStatus,
  type Target,
  toInput,
  typesFor,
} from './statement'
import { isPdf, readStatementPdf } from './statementPdf'

type Loaded = { name: string; rows: string[][]; pdf: boolean }

const STATUS_LABEL: Record<StatementStatus, string> = {
  novo: 'Novo',
  corrigir: 'Corrigir',
  pendente: 'Falta escolher',
  duplicado: 'Já registrado',
  invalido: 'Com problema',
}

const STATUS_STYLE: Record<StatementStatus, string> = {
  novo: 'bg-sage text-deep-aubergine',
  corrigir: 'bg-butter text-deep-aubergine',
  pendente: 'bg-rose-dust text-deep-aubergine',
  duplicado: 'bg-lilac-wash text-plum',
  invalido: 'bg-rose-dust text-deep-aubergine',
}

const NOTHING = { transactions: [], transfers: [] }
const ROW_SELECT =
  'min-h-11 max-w-full min-w-0 flex-1 basis-40 rounded-xl border border-line bg-surface px-3 text-sm'

const TYPE_LABEL: Record<'entrada' | 'saida', Record<RowType, string>> = {
  entrada: {
    lancamento: 'Entrada',
    reserva: 'Retirada do cofrinho',
    fatura: '',
    transferencia: 'Transferência entre minhas contas',
  },
  saida: {
    lancamento: 'Saída',
    reserva: 'Guardado no cofrinho',
    fatura: 'Pagamento de fatura',
    transferencia: 'Transferência entre minhas contas',
  },
}

const CHOICE_LABEL: Record<RowType, string> = {
  lancamento: '',
  reserva: 'Cofrinho',
  fatura: 'Fatura',
  transferencia: 'Outra conta',
}

/** Importar o extrato em CSV ou PDF, com prévia e correção antes de salvar. */
export function ImportDialog({ onClose }: { onClose: () => void }) {
  const id = useId()
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [fileError, setFileError] = useState<string | null>(null)
  const [reading, setReading] = useState(false)
  const [header, setHeader] = useState(true)
  const [map, setMap] = useState<ColumnMap>({
    date: null,
    description: null,
    amount: null,
    category: null,
  })
  const [invertSign, setInvertSign] = useState(false)
  // Linhas que a pessoa marcou ou desmarcou; as outras seguem o padrão (só as novas).
  const [picked, setPicked] = useState<Map<number, boolean>>(new Map())
  const [serverError, setServerError] = useState<string | null>(null)
  // O que a pessoa mudou no palpite de cada linha.
  const [changed, setChanged] = useState<Map<number, Target>>(new Map())
  const { user } = useAuth()
  const [ownName, setOwnName] = useState(() => String(user?.user_metadata?.full_name ?? ''))
  const account = useAccountChoice()
  const importMutation = useImportStatement()
  const toast = useToast()

  const mapped = map.date !== null && map.description !== null && map.amount !== null
  const range = loaded && mapped ? dateRange(loaded.rows, header, map) : null
  const existing = useExistingMovements(range && searchRange(range))
  const bills = useBills()
  const payments = useBillPayments()
  const pots = usePots()
  const reserves = useReserveMovements()
  const purchases = useCardPurchasesFrom(addMonths(monthOf(range?.from ?? todayISO()), -1))
  const queries = [bills, payments, pots, reserves, purchases]
  const failed = existing.isError || queries.some((q) => q.isError)

  // Sem nenhuma data válida não há o que conferir: a prévia mostra só os problemas.
  const found = range === null ? NOTHING : existing.data
  const ctx = useMemo<StatementContext | null>(
    () =>
      found && bills.data && payments.data && pots.data && purchases.data
        ? {
            accountId: account.value,
            ownName,
            accounts: account.accounts,
            bills: bills.data,
            payments: payments.data,
            pots: pots.data,
            purchases: purchases.data,
            existing: found.transactions,
            transfers: found.transfers,
          }
        : null,
    [
      found,
      bills.data,
      payments.data,
      pots.data,
      purchases.data,
      account.value,
      account.accounts,
      ownName,
    ],
  )
  const preview = useMemo(() => {
    if (!loaded || !mapped || !ctx) return null
    const idColumn = externalIdColumn(loaded.rows, header)
    return reviewStatement(
      buildPreview(loaded.rows, header, map, [], { invertSign }),
      (line) => (idColumn === null ? null : loaded.rows[line - 1][idColumn]?.slice(0, 200) || null),
      ctx,
      changed,
    )
  }, [loaded, mapped, ctx, header, map, invertSign, changed])

  const canChoose = (r: StatementRow) => r.transaction !== undefined && !r.problem
  const isChosen = (r: StatementRow) =>
    canChoose(r) && (picked.get(r.line) ?? (r.status === 'novo' || r.status === 'corrigir'))
  const chosen = preview?.filter(isChosen) ?? []
  const counts = { novo: 0, corrigir: 0, pendente: 0, duplicado: 0, invalido: 0 }
  for (const r of preview ?? []) counts[r.status]++
  const changes = ctx ? potChanges(chosen, ctx, potBalances(ctx.pots, reserves.data ?? [])) : []
  const total = loaded ? loaded.rows.length - (header ? 1 : 0) : 0

  async function onFile(file: File | undefined) {
    if (!file) return
    setFileError(null)
    try {
      const pdf = isPdf(file)
      setReading(true)
      const { rows, holder } = pdf
        ? await readStatementPdf(file)
        : { rows: await readCsv(file), holder: null }
      const withHeader = pdf || hasHeader(rows)
      setLoaded({ name: file.name, rows, pdf })
      setHeader(withHeader)
      setMap(guessColumns(rows, withHeader))
      if (pdf) setInvertSign(false)
      if (holder) setOwnName(holder)
      const from = accountIn(pdf ? 'Mercado Pago' : file.name, account.accounts)
      if (from) account.onChange(from)
      forget()
    } catch (err) {
      setLoaded(null)
      setFileError(
        err instanceof Error && err.message ? err.message : 'Não deu para ler esse arquivo.',
      )
    } finally {
      setReading(false)
    }
  }

  /** As linhas mudaram: o que foi marcado nelas não vale mais. */
  function forget() {
    setPicked(new Map())
    setChanged(new Map())
  }

  function changeTarget(row: StatementRow, target: Target) {
    setChanged((all) => new Map(all).set(row.line, target))
    setPicked((all) => {
      const next = new Map(all)
      next.delete(row.line)
      return next
    })
  }

  function changeMap(key: keyof ColumnMap, column: number | null) {
    setMap((m) => ({ ...m, [key]: column }))
    forget()
  }

  async function onConfirm() {
    if (chosen.length === 0 || !ctx) return
    setServerError(null)
    try {
      await importMutation.mutateAsync({
        accountId: account.value || null,
        rows: chosen.filter((r) => r.insert).map((r) => toInput(r, ctx)),
        replace: chosen.flatMap((r) => (r.replaces ? [r.replaces.id] : [])),
      })
      const n = chosen.length
      toast.show(n === 1 ? '1 lançamento importado.' : `${n} lançamentos importados.`)
      onClose()
    } catch {
      setServerError('Não deu para importar agora. Nada foi salvo; tente de novo.')
    }
  }

  return (
    <Dialog title="Importar extrato" onClose={onClose} size="lg">
      <div className="flex flex-col gap-5">
        <div>
          <p className="text-sm text-muted">
            Exporte o extrato do banco em CSV, ou baixe o PDF do Mercado Pago. O arquivo é lido no
            seu aparelho, e nada é salvo antes da sua confirmação.
          </p>
          <CsvPicker
            id={`${id}-file`}
            chosen={loaded !== null}
            pdf
            describedBy={fileError ? `${id}-file-error` : undefined}
            onFile={(file) => void onFile(file)}
          />
          {reading && (
            <p role="status" className="mt-2 text-sm text-muted">
              Lendo o arquivo…
            </p>
          )}
          {loaded && (
            <p className="mt-2 text-sm text-muted">
              {loaded.name} · {total} {total === 1 ? 'linha' : 'linhas'}
              {total > MAX_ROWS && ` (só as primeiras ${MAX_ROWS} entram)`}
            </p>
          )}
          {fileError && (
            <p id={`${id}-file-error`} role="alert" className="mt-2 text-sm text-plum">
              {fileError}
            </p>
          )}
        </div>

        {loaded && account.accounts.length > 0 && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <AccountField id={`${id}-account`} label="Conta deste extrato" choice={account} />
            <Field id={`${id}-name`} label="Seu nome no extrato">
              <input
                id={`${id}-name`}
                value={ownName}
                onChange={(e) => setOwnName(e.target.value)}
                maxLength={200}
                autoComplete="name"
                aria-describedby={`${id}-name-hint`}
                className={field}
              />
              <p id={`${id}-name-hint`} className="text-sm text-muted">
                Para reconhecer as transferências entre as suas contas.
              </p>
            </Field>
          </div>
        )}

        {loaded && !loaded.pdf && (
          <fieldset className="flex flex-col gap-3">
            <legend className="mb-1 font-display text-base font-semibold">Colunas</legend>
            <ColumnFields
              id={id}
              rows={loaded.rows}
              header={header}
              map={map}
              onChange={changeMap}
            />
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={header}
                onChange={(e) => {
                  setHeader(e.target.checked)
                  forget()
                }}
                className="size-4 accent-plum"
              />
              A primeira linha é o cabeçalho
            </label>
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={invertSign}
                onChange={(e) => {
                  setInvertSign(e.target.checked)
                  forget()
                }}
                className="size-4 accent-plum"
              />
              Os gastos aparecem como valores positivos (comum em fatura de cartão)
            </label>
          </fieldset>
        )}

        {loaded && !mapped && (
          <p className="text-sm text-muted">Escolha as colunas de data, descrição e valor.</p>
        )}
        {loaded && mapped && failed && (
          <p role="alert" className="text-sm text-plum">
            Não deu para conferir o que já está registrado. Confira sua conexão e tente de novo.
          </p>
        )}
        {loaded && mapped && !preview && !failed && (
          <p className="text-sm text-muted">Conferindo o que já está registrado…</p>
        )}

        {preview && (
          <section aria-labelledby={`${id}-preview`} className="flex flex-col gap-2">
            <h3 id={`${id}-preview`} className="font-display text-base font-semibold">
              Prévia
            </h3>
            <p className="text-sm text-muted" aria-live="polite">
              {counts.novo} {counts.novo === 1 ? 'novo' : 'novos'} · {counts.duplicado} já{' '}
              {counts.duplicado === 1 ? 'registrado' : 'registrados'} · {counts.invalido} com
              problema
              {counts.corrigir > 0 && ` · ${counts.corrigir} para corrigir`}
              {counts.pendente > 0 && ` · ${counts.pendente} esperando sua escolha`}. Confira o que
              cada linha vai virar. O que já está registrado fica de fora; marque se quiser importar
              mesmo assim.
            </p>
            {counts.corrigir > 0 && (
              <p className="text-sm text-muted">
                As linhas para corrigir já estão registradas como entrada ou saída comum. Ao
                importar, o registro certo entra no lugar.
              </p>
            )}
            <ul className="max-h-[28rem] overflow-y-auto rounded-xl border border-line-soft">
              {preview.map((r) => {
                const t = r.transaction
                const choices = ctx ? choicesFor(r, ctx) : []
                const label = t && `${t.description}, ${shortDate(t.occurred_on)}`
                return (
                  <li
                    key={r.line}
                    className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line-soft px-3 py-2 last:border-b-0"
                  >
                    {t ? (
                      <input
                        type="checkbox"
                        checked={isChosen(r)}
                        disabled={!canChoose(r)}
                        onChange={(e) => setPicked((p) => new Map(p).set(r.line, e.target.checked))}
                        aria-label={`Importar ${t.description}, ${formatBRL(t.amount)} em ${shortDate(t.occurred_on)}`}
                        className="size-4 shrink-0 accent-plum"
                      />
                    ) : (
                      <span className="size-4 shrink-0" aria-hidden="true" />
                    )}
                    <div className="min-w-0 flex-1 basis-[calc(100%-1.75rem)] text-sm sm:basis-0">
                      {t ? (
                        <>
                          <p className="line-clamp-2 break-words">{t.description}</p>
                          <p className="text-muted">
                            {[shortDate(t.occurred_on), t.category].filter(Boolean).join(' · ')}
                          </p>
                        </>
                      ) : (
                        <p className="text-muted">
                          Linha {r.line}: {r.problem}
                        </p>
                      )}
                    </div>
                    {t && (
                      <p
                        className={`pl-7 text-sm font-medium sm:pl-0 ${t.kind === 'entrada' ? 'text-orchid-ink' : 'text-plum'}`}
                      >
                        {t.kind === 'entrada' ? '+ ' : '− '}
                        {formatBRL(t.amount)}
                      </p>
                    )}
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${STATUS_STYLE[r.status]}`}
                    >
                      {STATUS_LABEL[r.status]}
                    </span>
                    {t && ctx && (
                      <div className="flex min-w-0 basis-full flex-wrap gap-2 pl-7">
                        <select
                          aria-label={`Tipo de ${label}`}
                          value={r.target.type}
                          onChange={(e) => {
                            const type = e.target.value as RowType
                            changeTarget(r, { type, choice: defaultChoice(type, t, ctx) })
                          }}
                          className={ROW_SELECT}
                        >
                          {typesFor(t, ctx).map((type) => (
                            <option key={type} value={type}>
                              {TYPE_LABEL[t.kind][type]}
                            </option>
                          ))}
                        </select>
                        {choices.length > 0 && (
                          <select
                            aria-label={`${CHOICE_LABEL[r.target.type]} de ${label}`}
                            value={r.target.choice}
                            onChange={(e) =>
                              changeTarget(r, { ...r.target, choice: e.target.value })
                            }
                            className={ROW_SELECT}
                          >
                            {choices.map((c) => (
                              <option key={c.value} value={c.value}>
                                {c.label}
                              </option>
                            ))}
                          </select>
                        )}
                        {(r.problem ?? r.note) && r.status !== 'invalido' && (
                          <p className="basis-full text-sm text-plum">{r.problem ?? r.note}.</p>
                        )}
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
            {changes.length > 0 && (
              <ul aria-label="Como ficam os cofrinhos" className="text-sm text-muted">
                {changes.map((c) => (
                  <li key={c.name}>
                    {c.before === null
                      ? `${c.name}: novo cofrinho, com ${formatBRL(c.after)}`
                      : c.before === c.after
                        ? `${c.name}: continua com ${formatBRL(c.after)}`
                        : `${c.name}: de ${formatBRL(c.before)} para ${formatBRL(c.after)}`}
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {serverError && (
          <p role="alert" className="text-sm text-plum">
            {serverError}
          </p>
        )}

        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="min-h-11 rounded-xl px-4 text-sm">
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => void onConfirm()}
            disabled={chosen.length === 0 || importMutation.isPending}
            className="min-h-11 rounded-xl bg-plum px-5 text-sm font-medium text-on-accent hover:bg-deep-aubergine disabled:opacity-60"
          >
            {importMutation.isPending
              ? 'Importando…'
              : chosen.length === 1
                ? 'Importar 1 lançamento'
                : `Importar ${chosen.length} lançamentos`}
          </button>
        </div>
      </div>
    </Dialog>
  )
}
