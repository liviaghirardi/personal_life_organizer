import { FileUp } from 'lucide-react'
import { field } from '../studies/Field'
import type { ColumnMap } from './csvImport'

/** Botão que abre a escolha do arquivo. */
export function CsvPicker({
  id,
  chosen,
  describedBy,
  pdf = false,
  onFile,
}: {
  id: string
  chosen: boolean
  describedBy?: string
  /** Aceita também PDF. */
  pdf?: boolean
  onFile: (file: File | undefined) => void
}) {
  return (
    <label
      htmlFor={id}
      className="mt-3 flex min-h-11 w-fit cursor-pointer items-center gap-2 rounded-xl border border-line px-4 text-sm font-medium hover:border-soft-lilac has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-plum"
    >
      <FileUp size={16} strokeWidth={1.8} aria-hidden="true" />
      {chosen ? 'Trocar arquivo' : pdf ? 'Escolher arquivo CSV ou PDF' : 'Escolher arquivo CSV'}
      <input
        id={id}
        data-autofocus
        type="file"
        accept={pdf ? '.csv,text/csv,.pdf,application/pdf' : '.csv,text/csv'}
        aria-describedby={describedBy}
        className="sr-only"
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          onFile(file)
        }}
      />
    </label>
  )
}

const COLUMNS: { key: keyof ColumnMap; label: string; optional?: boolean }[] = [
  { key: 'date', label: 'Data' },
  { key: 'description', label: 'Descrição' },
  { key: 'amount', label: 'Valor' },
  { key: 'category', label: 'Categoria', optional: true },
]

/** Qual coluna do arquivo é cada informação. */
export function ColumnFields({
  id,
  rows,
  header,
  map,
  onChange,
}: {
  id: string
  rows: string[][]
  header: boolean
  map: ColumnMap
  onChange: (key: keyof ColumnMap, column: number | null) => void
}) {
  const width = Math.max(...rows.map((r) => r.length))
  function columnLabel(col: number): string {
    if (header && rows[0][col]) return rows[0][col]
    const sample = rows[header ? 1 : 0]?.[col]
    return sample ? `Coluna ${col + 1} (ex.: ${sample.slice(0, 30)})` : `Coluna ${col + 1}`
  }
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {COLUMNS.map(({ key, label, optional }) => (
        <div key={key} className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-${key}`} className="text-sm text-muted">
            {label} {optional && <span className="text-muted">(opcional)</span>}
          </label>
          <select
            id={`${id}-${key}`}
            value={map[key] ?? ''}
            onChange={(e) => onChange(key, e.target.value === '' ? null : Number(e.target.value))}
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
  )
}
