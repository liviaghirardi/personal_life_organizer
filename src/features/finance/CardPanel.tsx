import { useId, useState } from 'react'
import type { HistoryPoint, limitUsage, Spending } from './cardStats'
import { BUDGET_WARNING_RATIO, formatBRL, type MonthKey, monthLabel, monthName } from './finance'

export const cardBox = 'rounded-card border border-line bg-surface p-5'

/** Quanto do limite já foi. */
export function LimitMeter({
  usage: { limit, used, free, ratio },
  name,
}: {
  usage: NonNullable<ReturnType<typeof limitUsage>>
  name: string
}) {
  const percent = Math.min(100, Math.round(ratio * 100))
  const color =
    ratio >= 1 ? 'bg-danger' : ratio >= BUDGET_WARNING_RATIO ? 'bg-warning' : 'bg-orchid'
  return (
    <div className="mt-3">
      <div
        role="meter"
        aria-label={`Limite usado de ${name}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        className="h-2 overflow-hidden rounded-full bg-lilac-wash"
      >
        <div className={`h-full rounded-full ${color}`} style={{ width: `${percent}%` }} />
      </div>
      <p className="mt-1.5 text-sm text-muted">
        {formatBRL(used)} do limite de {formatBRL(limit)} ·{' '}
        {free >= 0 ? `${formatBRL(free)} livres` : `passou ${formatBRL(-free)}`}
      </p>
    </div>
  )
}

/** Uma coluna por mês; tocar numa abre o mês dela. */
export function MonthHistory({
  title,
  points,
  selected,
  legend,
  onSelect,
}: {
  title: string
  points: HistoryPoint[]
  selected: MonthKey
  /** Nome das cores: mês escolhido, meses até o atual e os que ainda vêm. */
  legend: [string, string, string]
  onSelect: (month: MonthKey) => void
}) {
  const id = useId()
  const [hovered, setHovered] = useState<MonthKey | null>(null)
  const max = Math.max(...points.map((p) => p.total), 0)
  const shown = points.find((p) => p.month === (hovered ?? selected)) ?? points[0]!
  const hasFuture = points.some((p) => p.future && p.total > 0)

  return (
    <section aria-labelledby={id} className={cardBox}>
      <h2 id={id} className="font-display text-base font-semibold break-words">
        {title}
      </h2>
      <p className="mt-1 text-sm">
        <span className="font-medium">{formatBRL(shown.total)}</span>{' '}
        <span className="text-muted">
          em {monthLabel(shown.month)}
          {shown.future && ', já assumidos'}
        </span>
      </p>
      <ul
        className="mt-4 flex items-end border-b border-line"
        onMouseLeave={() => setHovered(null)}
      >
        {points.map((p) => {
          const current = p.month === selected
          return (
            <li key={p.month} className="min-w-0 flex-1">
              <button
                type="button"
                onClick={() => onSelect(p.month)}
                onMouseEnter={() => setHovered(p.month)}
                onFocus={() => setHovered(p.month)}
                onBlur={() => setHovered(null)}
                aria-current={current ? 'true' : undefined}
                aria-label={`${monthLabel(p.month)}: ${formatBRL(p.total)}${p.future ? ', já assumidos' : ''}`}
                className="group flex h-36 w-full items-end justify-center"
              >
                <span
                  aria-hidden="true"
                  className={`w-3/5 max-w-6 rounded-t transition-[height] duration-200 ${
                    current
                      ? 'bg-plum'
                      : p.future
                        ? 'bg-soft-lilac group-hover:bg-orchid'
                        : 'bg-orchid group-hover:bg-plum'
                  }`}
                  style={{
                    height: p.total > 0 ? `max(2px, ${(p.total / max) * 100}%)` : 0,
                  }}
                />
              </button>
            </li>
          )
        })}
      </ul>
      <div aria-hidden="true" className="mt-1.5 flex">
        {points.map((p) => (
          <span
            key={p.month}
            className={`min-w-0 flex-1 text-center text-xs ${p.month === selected ? 'font-semibold' : 'text-muted'}`}
          >
            {monthName(p.month).slice(0, 3)}
          </span>
        ))}
      </div>
      {hasFuture && (
        <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
          <Key color="bg-plum">{legend[0]}</Key>
          <Key color="bg-orchid">{legend[1]}</Key>
          <Key color="bg-soft-lilac">{legend[2]}</Key>
        </p>
      )}
    </section>
  )
}

function Key({ color, children }: { color: string; children: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={`size-2.5 rounded-sm ${color}`} aria-hidden="true" />
      {children}
    </span>
  )
}

const TOP = 6

/** Barras do maior para o menor; tocar numa filtra a tela, tocar de novo limpa. */
export function SpendingBars({
  title,
  rows,
  noun = ['compra', 'compras'],
  empty = 'Nenhuma compra nesta fatura.',
  selected,
  onSelect,
}: {
  title: string
  rows: Spending[]
  /** Singular e plural do que é contado. */
  noun?: [string, string]
  empty?: string
  selected: string | null
  onSelect: (row: Spending | null) => void
}) {
  const id = useId()
  const [all, setAll] = useState(false)
  const max = Math.max(...rows.map((r) => r.total), 0)
  const shown = all ? rows : rows.filter((r, i) => i < TOP || r.key === selected)

  return (
    <section aria-labelledby={id} className={cardBox}>
      <h2 id={id} className="font-display text-base font-semibold">
        {title}
      </h2>
      {rows.length === 0 ? (
        <p className="mt-2 text-sm text-muted">{empty}</p>
      ) : (
        <ul className="mt-2">
          {shown.map((r) => {
            const pressed = r.key === selected
            return (
              <li key={r.key}>
                <button
                  type="button"
                  aria-pressed={pressed}
                  onClick={() => onSelect(pressed ? null : r)}
                  className={`w-full rounded-xl px-2 py-2 text-left hover:bg-porcelain ${pressed ? 'bg-lilac-wash' : ''}`}
                >
                  <span className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="min-w-0 break-words">
                      {r.label}{' '}
                      <span className="whitespace-nowrap text-muted">
                        · {r.count} {r.count === 1 ? noun[0] : noun[1]}
                      </span>
                    </span>{' '}
                    <span className="font-medium whitespace-nowrap">{formatBRL(r.total)}</span>
                  </span>
                  <span
                    aria-hidden="true"
                    className={`mt-1.5 block h-2 rounded-r ${pressed ? 'bg-plum' : 'bg-orchid'}`}
                    style={{ width: r.total > 0 ? `max(2px, ${(r.total / max) * 100}%)` : 0 }}
                  />
                </button>
              </li>
            )
          })}
        </ul>
      )}
      {rows.length > TOP && (
        <button
          type="button"
          onClick={() => setAll((v) => !v)}
          aria-expanded={all}
          className="mt-1 min-h-11 rounded-xl px-2 text-sm text-plum hover:bg-porcelain"
        >
          {all ? 'Ver só os maiores' : `Ver todos (${rows.length})`}
        </button>
      )}
    </section>
  )
}
