import { addDays, type ISODate, weekdayIndex } from '../../lib/dates'
import type {
  AdjustMode,
  AdjustOptions,
  ContestDetail,
  ScheduleChange,
  TopicWithReviews,
} from './api'

/** Dias da semana na ordem do plano (study_minutes): segunda a domingo. */
export const PLAN_DAYS = [
  { short: 'Seg', long: 'Segunda' },
  { short: 'Ter', long: 'Terça' },
  { short: 'Qua', long: 'Quarta' },
  { short: 'Qui', long: 'Quinta' },
  { short: 'Sex', long: 'Sexta' },
  { short: 'Sáb', long: 'Sábado' },
  { short: 'Dom', long: 'Domingo' },
] as const

/** Horas que dá para escolher em cada dia (em minutos), de 0 a 10 h, de meia em meia hora. */
export const DAY_MINUTE_OPTIONS = Array.from({ length: 21 }, (_, i) => i * 30)
/** Tempo de um tópico (em minutos). */
export const TOPIC_MINUTE_OPTIONS = [30, 45, 60, 90, 120, 180, 240]

/** 0 → "folga", 90 → "1 h 30", 120 → "2 h", 45 → "45 min". */
export function durationText(minutes: number): string {
  if (minutes <= 0) return 'folga'
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  if (h === 0) return `${m} min`
  return m ? `${h} h ${String(m).padStart(2, '0')}` : `${h} h`
}

/** Quantos tópicos cabem num dia (pelo menos 1 se houver estudo). Igual à regra do banco. */
export function topicsPerDay(dayMinutes: number, topicMinutes: number): number {
  if (dayMinutes <= 0) return 0
  return Math.max(1, Math.floor(dayMinutes / topicMinutes))
}

/** Resumo do plano: "Seg a Sex · 10 h por semana · cerca de 10 tópicos". */
export function planSummary(studyMinutes: number[], topicMinutes: number): string {
  const total = studyMinutes.reduce((a, b) => a + b, 0)
  if (total === 0) return 'Nenhum dia de estudo no plano'
  const days = studyMinutes.map((m, i) => (m > 0 ? i : -1)).filter((i) => i >= 0)
  const topics = studyMinutes.reduce((a, m) => a + topicsPerDay(m, topicMinutes), 0)
  return [
    daysText(days),
    `${durationText(total)} por semana`,
    topics === 1 ? '1 tópico por semana' : `${topics} tópicos por semana`,
  ].join(' · ')
}

/** [0,1,2,3,4] → "Seg a Sex"; [0,2,4] → "Seg, Qua e Sex". */
function daysText(days: number[]): string {
  if (days.length === 7) return 'Todos os dias'
  const consecutive = days.every((d, i) => i === 0 || d === days[i - 1] + 1)
  const names = days.map((d) => PLAN_DAYS[d].short)
  if (consecutive && days.length >= 3) return `${names[0]} a ${names[names.length - 1]}`
  if (names.length === 1) return names[0]
  return `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}`
}

/** "seg, 01/02". */
export function dayText(day: ISODate): string {
  const [, m, d] = day.split('-')
  return `${PLAN_DAYS[weekdayIndex(day)].short.toLowerCase()}, ${d}/${m}`
}

/** Dia planejado para estudar o tópico (se ainda não estudou). */
export function plannedFor(topic: TopicWithReviews): ISODate | null {
  if (topic.studied_on) return null
  const item = topic.study_item
  if (!item?.date || item.item_completions.length > 0) return null
  return item.date
}

/** Quantos tópicos ainda sem estudo têm dia no cronograma. */
export function scheduleCoverage(contest: ContestDetail) {
  const pending = contest.contest_subjects.flatMap((s) =>
    s.contest_topics.filter((t) => !t.studied_on),
  )
  return { pending: pending.length, planned: pending.filter((t) => plannedFor(t)).length }
}

// ------------------------------------------------------------------- reajuste

export const MODE_LABELS: Record<AdjustMode, string> = {
  empurrar: 'Empurrar',
  redistribuir: 'Redistribuir até a prova',
  pular: 'Pular dias',
}

export const MODE_HINTS: Record<AdjustMode, string> = {
  empurrar: 'Precisa de mais tempo? Adia estudos e revisões pendentes, mantendo a ordem.',
  redistribuir:
    'Espalha os tópicos que faltam até a véspera da prova, alternando as matérias e respeitando suas horas.',
  pular: 'Um imprevisto? O que caía nesses dias vai para o próximo dia livre.',
}

export type AdjustDraft = {
  mode: AdjustMode
  from: ISODate
  days: string
  dates: ISODate[]
}

export function emptyAdjustDraft(today: ISODate): AdjustDraft {
  return { mode: 'empurrar', from: today, days: '1', dates: [] }
}

/** Confere o formulário e monta as opções da função do banco. */
export function adjustOptions(
  d: AdjustDraft,
  examDate: ISODate | null,
): { options: AdjustOptions } | { error: string } {
  if (d.mode === 'empurrar') {
    const days = Number(d.days)
    if (!Number.isInteger(days) || days < 1 || days > 365) {
      return { error: 'Escolha de 1 a 365 dias.' }
    }
    if (!d.from) return { error: 'Escolha a partir de quando.' }
    return { options: { from: d.from, days } }
  }
  if (d.mode === 'redistribuir') {
    if (!examDate) return { error: 'Adicione a data da prova no concurso para redistribuir.' }
    if (!d.from) return { error: 'Escolha a partir de quando.' }
    if (d.from >= examDate) return { error: 'Escolha um dia antes da prova.' }
    return { options: { from: d.from } }
  }
  if (d.dates.length === 0) return { error: 'Adicione pelo menos um dia.' }
  return { options: { dates: [...d.dates].sort() } }
}

/** Adiciona um dia à lista de pular (sem repetir, em ordem). */
export function addSkipDate(dates: ISODate[], day: ISODate): ISODate[] {
  return dates.includes(day) ? dates : [...dates, day].sort()
}

/** "Nada muda" / "1 item vai mudar" / "5 itens vão mudar". */
export function changesText(n: number, applied = false): string {
  if (n === 0) return applied ? 'Nada mudou' : 'Nada muda'
  if (applied) return n === 1 ? '1 item mudou de dia' : `${n} itens mudaram de dia`
  return n === 1 ? '1 item vai mudar' : `${n} itens vão mudar`
}

/** Prévia agrupada por dia de destino. */
export function changesByDay(changes: ScheduleChange[]) {
  const groups = new Map<ISODate, ScheduleChange[]>()
  for (const c of changes) {
    const list = groups.get(c.to) ?? []
    list.push(c)
    groups.set(c.to, list)
  }
  return [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([day, list]) => ({ day, changes: list }))
}

/** Sugestão de dia para pular: amanhã, ou o dia seguinte ao último escolhido. */
export function nextSkipSuggestion(dates: ISODate[], today: ISODate): ISODate {
  return dates.length ? addDays(dates[dates.length - 1], 1) : addDays(today, 1)
}
