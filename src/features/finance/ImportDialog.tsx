import { FileUp } from 'lucide-react'
import { useId, useState } from 'react'
import { Dialog } from '../../ui/Dialog'
import { useToast } from '../../ui/useToast'
import { field } from '../studies/Field'
import { AccountField } from './AccountField'
import {
  buildPreview,
  type ColumnMap,
  dateRange,
  decodeCsv,
  guessColumns,
  hasHeader,
  MAX_CSV_BYTES,
  MAX_ROWS,
  parseCsv,
  type PreviewRow,
} from './csvImport'
import { formatBRL, shortDate } from './finance'
import { useAccountChoice, useExistingTransactions, useImportTransactions } from './hooks'

type Loaded = { name: string; rows: string[][] }

const COLUMNS: { key: keyof ColumnMap; label: string; optional?: boolean }[] = [
  { key: 'date', label: 'Data' },
  { key: 'description', label: 'Descrição' },
  { key: 'amount', label: 'Valor' },
  { key: 'category', label: 'Categoria', optional: true },
]

const STATUS_LABEL: Record<PreviewRow['status'], string> = {
  novo: 'Novo',
  duplicado: 'Já registrado',
  invalido: 'Com problema',
}

const STATUS_STYLE: Record<PreviewRow['status'], string> = {
  novo: 'bg-sage text-deep-aubergine',
  duplicado: 'bg-lilac-wash text-plum',
  invalido: 'bg-rose-dust text-deep-aubergine',
}

/** Lê o arquivo; o erro já vem na voz do LUNÉ. */
async function readCsv(file: File): Promise<string[][]> {
  if (file.size > MAX_CSV_BYTES)
    throw new Error('O arquivo passa de 2 MB. Exporte um período menor.')
  const text = decodeCsv(await file.arrayBuffer())
  const rows = parseCsv(text)
  if (rows.length === 0) throw new Error('O arquivo está vazio.')
  if (Math.max(...rows.map((r) => r.length)) < 2)
    throw new Error('Não encontramos colunas nesse arquivo. Ele é mesmo um CSV?')
  return rows
}

/** Importar lançamentos de um extrato em CSV, com prévia antes de salvar. */
export function ImportDialog({ onClose }: { onClose: () => void }) {
  const id = useId()
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [fileError, setFileError] = useState<string | null>(null)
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
  const account = useAccountChoice()
  const importMutation = useImportTransactions()
  const toast = useToast()

  const mapped = map.date !== null && map.description !== null && map.amount !== null
  const range = loaded && mapped ? dateRange(loaded.rows, header, map) : null
  const existing = useExistingTransactions(range)

  // Sem nenhuma data válida não há o que conferir: a prévia mostra só os problemas.
  const preview =
    loaded && mapped && (range === null || existing.data)
      ? buildPreview(loaded.rows, header, map, existing.data ?? [], { invertSign })
      : null
  const isChosen = (r: PreviewRow) =>
    r.status !== 'invalido' && (picked.get(r.line) ?? r.status === 'novo')
  const chosen = preview?.filter(isChosen) ?? []
  const counts = { novo: 0, duplicado: 0, invalido: 0 }
  for (const r of preview ?? []) counts[r.status]++
  const total = loaded ? loaded.rows.length - (header ? 1 : 0) : 0

  async function onFile(file: File | undefined) {
    if (!file) return
    setFileError(null)
    try {
      const rows = await readCsv(file)
      const withHeader = hasHeader(rows)
      setLoaded({ name: file.name, rows })
      setHeader(withHeader)
      setMap(guessColumns(rows, withHeader))
      setPicked(new Map())
    } catch (err) {
      setLoaded(null)
      setFileError(
        err instanceof Error && err.message ? err.message : 'Não deu para ler esse arquivo.',
      )
    }
  }

  function changeMap(key: keyof ColumnMap, value: string) {
    setMap((m) => ({ ...m, [key]: value === '' ? null : Number(value) }))
    setPicked(new Map())
  }

  function columnLabel(col: number): string {
    if (!loaded) return ''
    if (header && loaded.rows[0][col]) return loaded.rows[0][col]
    const sample = loaded.rows[header ? 1 : 0]?.[col]
    return sample ? `Coluna ${col + 1} (ex.: ${sample.slice(0, 30)})` : `Coluna ${col + 1}`
  }

  async function onConfirm() {
    if (chosen.length === 0) return
    setServerError(null)
    try {
      const n = await importMutation.mutateAsync(
        chosen.map((r) => ({ ...r.transaction!, ...account.values })),
      )
      toast.show(n === 1 ? '1 lançamento importado.' : `${n} lançamentos importados.`)
      onClose()
    } catch {
      setServerError('Não deu para importar agora. Nada foi salvo; tente de novo.')
    }
  }

  const width = loaded ? Math.max(...loaded.rows.map((r) => r.length)) : 0

  return (
    <Dialog title="Importar extrato" onClose={onClose} size="lg">
      <div className="flex flex-col gap-5">
        <div>
          <p className="text-sm text-muted">
            Exporte o extrato do banco em CSV e escolha o arquivo. Nada é salvo antes da sua
            confirmação.
          </p>
          <label
            htmlFor={`${id}-file`}
            className="mt-3 flex min-h-11 w-fit cursor-pointer items-center gap-2 rounded-xl border border-line px-4 text-sm font-medium hover:border-soft-lilac has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-plum"
          >
            <FileUp size={16} strokeWidth={1.8} aria-hidden="true" />
            {loaded ? 'Trocar arquivo' : 'Escolher arquivo CSV'}
            <input
              id={`${id}-file`}
              data-autofocus
              type="file"
              accept=".csv,text/csv"
              aria-describedby={fileError ? `${id}-file-error` : undefined}
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                void onFile(file)
              }}
            />
          </label>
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

        {loaded && (
          <AccountField id={`${id}-account`} label="Conta deste extrato" choice={account} />
        )}

        {loaded && (
          <fieldset className="flex flex-col gap-3">
            <legend className="mb-1 font-display text-base font-semibold">Colunas</legend>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {COLUMNS.map(({ key, label, optional }) => (
                <div key={key} className="flex flex-col gap-1.5">
                  <label htmlFor={`${id}-${key}`} className="text-sm text-muted">
                    {label} {optional && <span className="text-muted">(opcional)</span>}
                  </label>
                  <select
                    id={`${id}-${key}`}
                    value={map[key] ?? ''}
                    onChange={(e) => changeMap(key, e.target.value)}
                    className={field}
                  >
                    <option value="">{optional ? 'Nenhuma' : 'Escolha a coluna'}</option>
                    {Array.from({ length: width }, (_, col) => (
                      <option key={col} value={col}>
                        {columnLabel(col)}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={header}
                onChange={(e) => {
                  setHeader(e.target.checked)
                  setPicked(new Map())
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
                  setPicked(new Map())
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
        {loaded && mapped && existing.isError && (
          <p role="alert" className="text-sm text-plum">
            Não deu para conferir o que já está registrado. Confira sua conexão e tente de novo.
          </p>
        )}
        {loaded && mapped && !preview && !existing.isError && (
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
              problema. Lançamentos iguais aos que você já tem ficam de fora; marque se quiser
              importar mesmo assim.
            </p>
            <ul className="max-h-80 overflow-y-auto rounded-xl border border-line-soft">
              {preview.map((r) => {
                const t = r.transaction
                return (
                  <li
                    key={r.line}
                    className="flex items-center gap-3 border-b border-line-soft px-3 py-2 last:border-b-0"
                  >
                    {t ? (
                      <input
                        type="checkbox"
                        checked={isChosen(r)}
                        onChange={(e) => setPicked((p) => new Map(p).set(r.line, e.target.checked))}
                        aria-label={`Importar ${t.description}, ${formatBRL(t.amount)} em ${shortDate(t.occurred_on)}`}
                        className="size-4 shrink-0 accent-plum"
                      />
                    ) : (
                      <span className="size-4 shrink-0" aria-hidden="true" />
                    )}
                    <div className="min-w-0 flex-1 text-sm">
                      {t ? (
                        <>
                          <p className="truncate">{t.description}</p>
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
                        className={`text-sm font-medium ${t.kind === 'entrada' ? 'text-orchid-ink' : 'text-plum'}`}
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
                  </li>
                )
              })}
            </ul>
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
