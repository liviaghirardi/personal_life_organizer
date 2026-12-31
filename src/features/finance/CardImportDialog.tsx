import { useId, useMemo, useState } from 'react'
import type { ISODate } from '../../lib/dates'
import type { CardPurchase } from '../../lib/db'
import { type BadgeTone, Badge } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { Field, Select } from '../../ui/Field'
import { useToast } from '../../ui/useToast'
import {
  buildInvoicePreview,
  fileTotal,
  guessInvoiceMonth,
  type ImportCard,
  type ImportRow,
  type ImportStatus,
  readInvoice,
} from './cardImport'
import { ColumnFields, CsvPicker } from './CsvParts'
import { type ColumnMap, guessColumns, hasHeader, readCsv } from './csvImport'
import {
  addMonths,
  categorySuggestions,
  formatBRL,
  fromCents,
  invoiceTotal,
  type MonthKey,
  monthLabel,
  monthOf,
  shortDate,
  sumMoney,
} from './finance'
import { useCardHistory, useImportCardPurchases } from './hooks'

type Loaded = { name: string; rows: string[][]; header: boolean; map: ColumnMap }
type GoodRow = Exclude<ImportRow, { status: 'invalido' }>

const STATUS: Record<ImportStatus, { label: string; tone: BadgeTone }> = {
  novo: { label: 'Novo', tone: 'sage' },
  registrado: { label: 'Já registrado', tone: 'lilac' },
  anulado: { label: 'Estornado', tone: 'lilac' },
  pagamento: { label: 'Pagamento', tone: 'lilac' },
  invalido: { label: 'Com problema', tone: 'rose' },
}

/** Importar a fatura do cartão em CSV, com prévia antes de salvar. */
export function CardImportDialog({
  card,
  today,
  onImported,
  onClose,
}: {
  card: ImportCard
  today: ISODate
  /** Abre a fatura que acabou de ser importada. */
  onImported: (month: MonthKey) => void
  onClose: () => void
}) {
  const id = useId()
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [fileError, setFileError] = useState<string | null>(null)
  const [chosenMonth, setChosenMonth] = useState<MonthKey | null>(null)
  // O que a pessoa mudou; o resto segue o padrão.
  const [picked, setPicked] = useState<Map<number, boolean>>(new Map())
  const [categories, setCategories] = useState<Map<string, string>>(new Map())
  const [serverError, setServerError] = useState<string | null>(null)
  const history = useCardHistory()
  const importing = useImportCardPurchases()
  const toast = useToast()

  const lines = useMemo(() => {
    if (!loaded) return null
    const { date, description, amount } = loaded.map
    if (date === null || description === null || amount === null) return null
    return readInvoice(loaded.rows, loaded.header, loaded.map)
  }, [loaded])
  const guessed = lines && guessInvoiceMonth(lines, card)
  const month = chosenMonth ?? guessed ?? monthOf(today)
  const rows = useMemo(
    () => (lines && history.data ? buildInvoicePreview(lines, card, month, history.data) : null),
    [lines, history.data, card, month],
  )

  const good = rows?.filter((r): r is GoodRow => r.status !== 'invalido') ?? []
  const isChosen = (r: GoodRow) => picked.get(r.line) ?? r.status === 'novo'
  const chosen = good.filter(isChosen)
  // A mesma categoria vale para todas as compras do lugar.
  const groupOf = (r: GoodRow) => r.place || String(r.line)
  const categoryOf = (r: GoodRow) => categories.get(groupOf(r)) ?? r.purchase.category ?? ''
  const count = (status: ImportStatus) => rows?.filter((r) => r.status === status).length ?? 0
  const replaced = chosen.flatMap((r) => r.replaces)

  const months = useMemo(() => {
    const base = guessed ?? monthOf(today)
    return [-2, -1, 0, 1, 2].map((n) => addMonths(base, n))
  }, [guessed, today])

  async function onFile(file: File | undefined) {
    if (!file) return
    setFileError(null)
    setServerError(null)
    try {
      const rows = await readCsv(file)
      const header = hasHeader(rows)
      setLoaded({ name: file.name, rows, header, map: guessColumns(rows, header) })
    } catch (err) {
      setLoaded(null)
      setFileError(
        err instanceof Error && err.message ? err.message : 'Não deu para ler esse arquivo.',
      )
    }
    setChosenMonth(null)
    setPicked(new Map())
    setCategories(new Map())
  }

  async function onConfirm() {
    if (chosen.length === 0) return
    setServerError(null)
    try {
      await importing.mutateAsync({
        cardId: card.id,
        purchases: chosen.flatMap((r) => [
          { ...r.purchase, category: categoryOf(r).trim() || null },
          ...(r.shortened ? [r.shortened] : []),
        ]),
        replace: replaced.map((p) => p.id),
      })
      const n = chosen.length
      toast.show(
        `${n === 1 ? '1 item importado' : `${n} itens importados`} na fatura de ${monthLabel(month)}.`,
      )
      onImported(month)
      onClose()
    } catch {
      setServerError('Não deu para importar agora. Nada foi salvo; tente de novo.')
    }
  }

  const suggestions = categorySuggestions((history.data ?? []).map((p) => p.category))

  return (
    <Dialog title={`Importar fatura: ${card.name}`} onClose={onClose} size="lg">
      <div className="flex flex-col gap-5">
        <div>
          <p className="text-sm text-muted">
            Baixe a fatura fechada em CSV no app do cartão e escolha o arquivo. Nada é salvo antes
            da sua confirmação.
          </p>
          <CsvPicker
            id={`${id}-file`}
            chosen={loaded !== null}
            describedBy={fileError ? `${id}-file-error` : undefined}
            onFile={(file) => void onFile(file)}
          />
          {loaded && <p className="mt-2 text-sm break-words text-muted">{loaded.name}</p>}
          {fileError && (
            <p id={`${id}-file-error`} role="alert" className="mt-2 text-sm text-plum">
              {fileError}
            </p>
          )}
        </div>

        {loaded && (
          <>
            <Field id={`${id}-month`} label="Fatura que vence em">
              <Select
                id={`${id}-month`}
                value={month}
                onChange={(e) => {
                  setChosenMonth(e.target.value)
                  setPicked(new Map())
                }}
              >
                {months.map((m) => (
                  <option key={m} value={m}>
                    {monthLabel(m)}
                  </option>
                ))}
              </Select>
            </Field>
            <details open={lines === null}>
              <summary className="min-h-11 cursor-pointer py-2.5 text-sm text-plum">
                Conferir as colunas do arquivo
              </summary>
              <div className="mt-2">
                <ColumnFields
                  id={id}
                  rows={loaded.rows}
                  header={loaded.header}
                  map={loaded.map}
                  onChange={(key, column) => {
                    setLoaded({ ...loaded, map: { ...loaded.map, [key]: column } })
                    setPicked(new Map())
                  }}
                />
              </div>
            </details>
          </>
        )}

        {loaded && !lines && (
          <p className="text-sm text-muted">Escolha as colunas de data, descrição e valor.</p>
        )}
        {lines && history.isError && (
          <div role="alert" className="text-sm text-plum">
            <p>Não deu para conferir o que já está registrado.</p>
            <button
              type="button"
              onClick={() => void history.refetch()}
              className="min-h-11 underline underline-offset-4"
            >
              Tentar de novo
            </button>
          </div>
        )}
        {lines && history.isPending && (
          <p className="text-sm text-muted">Conferindo o que já está registrado…</p>
        )}

        {rows && (
          <section aria-labelledby={`${id}-preview`} className="flex flex-col gap-3">
            <h3 id={`${id}-preview`} className="font-display text-base font-semibold">
              Prévia
            </h3>
            <Totals
              file={fileTotal(rows)}
              after={totalAfter(history.data ?? [], card.id, month, chosen, replaced)}
            />
            <p className="text-sm text-muted" aria-live="polite">
              {[
                `${count('novo')} ${count('novo') === 1 ? 'novo' : 'novos'}`,
                count('registrado') > 0 &&
                  `${count('registrado')} já ${count('registrado') === 1 ? 'registrado' : 'registrados'}`,
                count('anulado') > 0 && `${count('anulado')} que se anulam`,
                count('pagamento') > 0 && 'o pagamento da fatura, que não entra',
                count('invalido') > 0 && `${count('invalido')} com problema`,
              ]
                .filter(Boolean)
                .join(' · ')}
              . A categoria que você mudar vale para todas as compras do mesmo lugar.
            </p>
            <ul className="max-h-96 overflow-y-auto rounded-xl border border-line-soft">
              {rows.map((r) => (
                <li
                  key={r.line}
                  className="border-b border-line-soft px-3 py-2.5 text-sm last:border-b-0"
                >
                  {r.status === 'invalido' ? (
                    <p className="text-muted">
                      Linha {r.line}: {r.problem}
                    </p>
                  ) : (
                    <Row
                      row={r}
                      checked={isChosen(r)}
                      category={categoryOf(r)}
                      listId={`${id}-categories`}
                      onCheck={(value) => setPicked((p) => new Map(p).set(r.line, value))}
                      onCategory={(value) =>
                        setCategories((all) => new Map(all).set(groupOf(r), value))
                      }
                    />
                  )}
                </li>
              ))}
            </ul>
            <datalist id={`${id}-categories`}>
              {suggestions.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </section>
        )}

        {serverError && (
          <p role="alert" className="text-sm text-plum">
            {serverError}
          </p>
        )}

        <div className="flex justify-end gap-2">
          <Button onClick={onClose} variant="quiet">
            Cancelar
          </Button>
          <Button
            onClick={() => void onConfirm()}
            disabled={chosen.length === 0 || importing.isPending}
            size="lg"
          >
            {importing.isPending
              ? 'Importando…'
              : `Importar ${chosen.length} ${chosen.length === 1 ? 'item' : 'itens'}`}
          </Button>
        </div>
      </div>
    </Dialog>
  )
}

/** Quanto a fatura vai somar aqui depois de importar o que está marcado. */
function totalAfter(
  history: CardPurchase[],
  cardId: string,
  month: MonthKey,
  chosen: GoodRow[],
  replaced: CardPurchase[],
) {
  const gone = new Set(replaced.map((p) => p.id))
  const kept = history.filter((p) => !gone.has(p.id))
  return sumMoney([invoiceTotal(kept, cardId, month), ...chosen.map((r) => fromCents(r.cents))])
}

function Totals({ file, after }: { file: number; after: number }) {
  const difference = sumMoney([after, -file])
  return (
    <div className="rounded-xl bg-porcelain p-3 text-sm">
      <dl className="grid grid-cols-2 gap-2">
        <div>
          <dt className="text-muted">Total no arquivo</dt>
          <dd className="font-medium">{formatBRL(file)}</dd>
        </div>
        <div>
          <dt className="text-muted">Como fica no LUNÉ</dt>
          <dd className="font-medium">{formatBRL(after)}</dd>
        </div>
      </dl>
      <p className="mt-2 text-muted">
        {difference === 0
          ? 'Os dois batem.'
          : `Diferença de ${formatBRL(Math.abs(difference))}: confira as linhas desmarcadas e o que você já tinha registrado.`}
      </p>
    </div>
  )
}

function Row({
  row: r,
  checked,
  category,
  listId,
  onCheck,
  onCategory,
}: {
  row: GoodRow
  checked: boolean
  category: string
  listId: string
  onCheck: (value: boolean) => void
  onCategory: (value: string) => void
}) {
  const { label, tone } = STATUS[r.status]
  const amount = fromCents(r.cents)
  const name = r.purchase.description
  return (
    <div className="flex items-start gap-3">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onCheck(e.target.checked)}
        aria-label={`Importar ${name}, ${formatBRL(amount)} em ${shortDate(r.date)}`}
        className="mt-1 size-4 shrink-0 accent-plum"
      />
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <p className="min-w-0 break-words">{name}</p>
          <p className="shrink-0 font-medium">{formatBRL(amount)}</p>
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-muted">
          <span>
            {shortDate(r.date)}
            {r.count > 1 && ` · parcela ${r.number} de ${r.count}`}
            {r.settled && ` · parcelas ${r.settled.from} a ${r.settled.to}, pagas juntas`}
          </span>
          <Badge tone={tone}>{label}</Badge>
          {checked && (
            <input
              value={category}
              onChange={(e) => onCategory(e.target.value)}
              list={listId}
              maxLength={60}
              placeholder="Categoria"
              aria-label={`Categoria de ${name}, ${shortDate(r.date)}`}
              className="min-h-9 w-36 rounded-lg border border-line bg-surface px-2 text-sm"
            />
          )}
        </div>
        {r.existing && r.existing.description !== name && (
          <p className="mt-1 text-muted">Você registrou como “{r.existing.description}”.</p>
        )}
        {checked && r.settled && r.replaces.length > 0 && (
          <p className="mt-1 text-muted">
            {r.replaces.length === 1
              ? 'Entra no lugar da compra parcelada'
              : `Entra no lugar de ${r.replaces.length} compras parceladas`}
            {r.shortened
              ? '. As parcelas de antes continuam nas faturas delas.'
              : ', como uma compra só.'}
          </p>
        )}
        {checked && !r.settled && r.replaces.length > 0 && (
          <p className="mt-1 text-muted">
            Entra no lugar de {r.replaces.map((p) => `“${p.description}”`).join(' e ')}, com as{' '}
            {r.count} parcelas nas faturas certas.
          </p>
        )}
      </div>
    </div>
  )
}
