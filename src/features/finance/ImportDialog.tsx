import { useId, useState } from 'react'
import { Dialog } from '../../ui/Dialog'
import { useToast } from '../../ui/useToast'
import { AccountField } from './AccountField'
import { ColumnFields, CsvPicker } from './CsvParts'
import {
  buildPreview,
  type ColumnMap,
  dateRange,
  guessColumns,
  hasHeader,
  MAX_ROWS,
  type PreviewRow,
  readCsv,
} from './csvImport'
import { formatBRL, shortDate } from './finance'
import { useAccountChoice, useExistingTransactions, useImportTransactions } from './hooks'

type Loaded = { name: string; rows: string[][] }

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

  function changeMap(key: keyof ColumnMap, column: number | null) {
    setMap((m) => ({ ...m, [key]: column }))
    setPicked(new Map())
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

  return (
    <Dialog title="Importar extrato" onClose={onClose} size="lg">
      <div className="flex flex-col gap-5">
        <div>
          <p className="text-sm text-muted">
            Exporte o extrato do banco em CSV e escolha o arquivo. Nada é salvo antes da sua
            confirmação.
          </p>
          <CsvPicker
            id={`${id}-file`}
            chosen={loaded !== null}
            describedBy={fileError ? `${id}-file-error` : undefined}
            onFile={(file) => void onFile(file)}
          />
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
