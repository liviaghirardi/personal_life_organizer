import { useId, useState } from 'react'
import { type ISODate, parseISODate, weekdayIndex } from '../../lib/dates'
import {
  describeRepeat,
  type Frequency,
  parseRRule,
  type Repeat,
  toRRule,
  WEEKDAYS,
  type Weekday,
} from './recurrence'

type RepeatPickerProps = {
  /** RRULE atual, ou null para "não se repete". */
  value: string | null
  onChange: (rrule: string | null) => void
  /** Data de início do item: define "toda segunda", "todo dia 10" etc. */
  startDate: ISODate | null
  id?: string
}

const SHORT: Record<Weekday, string> = {
  MO: 'S',
  TU: 'T',
  WE: 'Q',
  TH: 'Q',
  FR: 'S',
  SA: 'S',
  SU: 'D',
}
const LONG: Record<Weekday, string> = {
  MO: 'Segunda',
  TU: 'Terça',
  WE: 'Quarta',
  TH: 'Quinta',
  FR: 'Sexta',
  SA: 'Sábado',
  SU: 'Domingo',
}
const UNIT: Record<Frequency, [string, string]> = {
  DAILY: ['dia', 'dias'],
  WEEKLY: ['semana', 'semanas'],
  MONTHLY: ['mês', 'meses'],
  YEARLY: ['ano', 'anos'],
}

const CUSTOM = 'custom'

function presets(start: ISODate | null): { label: string; rrule: string }[] {
  const list: Repeat[] = [
    { freq: 'DAILY', interval: 1, byDay: [] },
    { freq: 'WEEKLY', interval: 1, byDay: ['MO', 'TU', 'WE', 'TH', 'FR'] },
  ]
  if (start) {
    list.push(
      { freq: 'WEEKLY', interval: 1, byDay: [WEEKDAYS[weekdayIndex(start)]] },
      { freq: 'MONTHLY', interval: 1, byDay: [] },
      { freq: 'YEARLY', interval: 1, byDay: [] },
    )
  }
  return list.map((r) => ({ label: describeRepeat(r, start), rrule: toRRule(r) }))
}

/** Campo de repetição: atalhos comuns e um modo "Personalizar". */
export function RepeatPicker({ value, onChange, startDate, id }: RepeatPickerProps) {
  const autoId = useId()
  const selectId = id ?? autoId
  const options = presets(startDate)
  const isPreset = value === null || options.some((o) => o.rrule === value)
  const [customOpen, setCustomOpen] = useState(!isPreset)
  // Texto do intervalo enquanto a pessoa digita (pode ficar vazio por um instante).
  const [intervalDraft, setIntervalDraft] = useState<string | null>(null)
  const showCustom = customOpen || !isPreset
  const repeat = parseRRule(value)

  function handleSelect(next: string) {
    if (next === CUSTOM) {
      setCustomOpen(true)
      if (!repeat) onChange(toRRule({ freq: 'WEEKLY', interval: 1, byDay: defaultDays() }))
      return
    }
    setCustomOpen(false)
    onChange(next === '' ? null : next)
  }

  function defaultDays(): Weekday[] {
    return startDate ? [WEEKDAYS[weekdayIndex(startDate)]] : ['MO']
  }

  function update(patch: Partial<Repeat>) {
    const base: Repeat = repeat ?? { freq: 'WEEKLY', interval: 1, byDay: defaultDays() }
    const next = { ...base, ...patch }
    if (next.freq !== 'WEEKLY') next.byDay = []
    else if (next.byDay.length === 0) next.byDay = defaultDays()
    onChange(toRRule(next))
  }

  function toggleDay(day: Weekday) {
    if (!repeat) return
    const has = repeat.byDay.includes(day)
    if (has && repeat.byDay.length === 1) return // pelo menos um dia
    update({ byDay: has ? repeat.byDay.filter((d) => d !== day) : [...repeat.byDay, day] })
  }

  const selectValue = showCustom ? CUSTOM : (value ?? '')

  return (
    <div className="flex flex-col gap-3">
      <select
        id={selectId}
        value={selectValue}
        onChange={(e) => handleSelect(e.target.value)}
        className="min-h-11 rounded-xl border border-line bg-surface px-3 text-[15px] focus-visible:outline-plum"
      >
        <option value="">Não se repete</option>
        {options.map((o) => (
          <option key={o.rrule} value={o.rrule}>
            {o.label}
          </option>
        ))}
        <option value={CUSTOM}>Personalizar…</option>
      </select>

      {showCustom && repeat && (
        <fieldset className="rounded-xl border border-line-soft bg-porcelain p-3">
          <legend className="sr-only">Repetição personalizada</legend>
          <div className="flex items-center gap-2 text-[15px]">
            <label htmlFor={`${selectId}-interval`}>A cada</label>
            <input
              id={`${selectId}-interval`}
              type="number"
              inputMode="numeric"
              min={1}
              max={999}
              value={intervalDraft ?? repeat.interval}
              onChange={(e) => {
                setIntervalDraft(e.target.value)
                const n = Math.trunc(Number(e.target.value))
                if (n >= 1 && n <= 999) update({ interval: n })
              }}
              onBlur={() => setIntervalDraft(null)}
              className="min-h-11 w-16 rounded-xl border border-line bg-surface px-2 text-center"
            />
            <label htmlFor={`${selectId}-freq`} className="sr-only">
              Unidade
            </label>
            <select
              id={`${selectId}-freq`}
              value={repeat.freq}
              onChange={(e) => update({ freq: e.target.value as Frequency })}
              className="min-h-11 rounded-xl border border-line bg-surface px-3"
            >
              {(Object.keys(UNIT) as Frequency[]).map((f) => (
                <option key={f} value={f}>
                  {UNIT[f][repeat.interval === 1 ? 0 : 1]}
                </option>
              ))}
            </select>
          </div>

          {repeat.freq === 'WEEKLY' && (
            <div className="mt-3 flex gap-1.5" role="group" aria-label="Dias da semana">
              {WEEKDAYS.map((day) => {
                const on = repeat.byDay.includes(day)
                return (
                  <button
                    key={day}
                    type="button"
                    aria-pressed={on}
                    aria-label={LONG[day]}
                    title={LONG[day]}
                    onClick={() => toggleDay(day)}
                    className={`size-10 rounded-full text-sm font-medium ${
                      on
                        ? 'bg-plum text-on-accent'
                        : 'border border-line bg-surface text-muted hover:bg-lavender-mist'
                    }`}
                  >
                    {SHORT[day]}
                  </button>
                )
              })}
            </div>
          )}

          {repeat.freq === 'MONTHLY' && startDate && (
            <p className="mt-3 text-sm text-muted">
              No dia {parseISODate(startDate).getUTCDate()}. Meses sem esse dia são pulados.
            </p>
          )}

          <p className="mt-3 text-sm font-medium text-plum">{describeRepeat(repeat, startDate)}</p>
        </fieldset>
      )}
    </div>
  )
}
