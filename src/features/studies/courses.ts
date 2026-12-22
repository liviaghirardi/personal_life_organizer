import { daysBetween, todayISO } from '../../lib/dates'
import type { CourseStatus } from '../../lib/db'

/** O que o cálculo precisa de cada avaliação. */
export type GradeLike = { weight: number; score: number | null }

export type CourseAverage = {
  /** Média ponderada das notas que já saíram (0 a 10), ou null sem notas. */
  average: number | null
  /** Todas as avaliações já têm nota. */
  final: boolean
  /** Soma dos pesos das avaliações que ainda não têm nota. */
  pendingWeight: number
}

/** Arredonda para 2 casas (evita 5,999999 virar "abaixo de 6"). */
const round2 = (n: number) => Math.round(n * 100) / 100

/**
 * Média ponderada: soma(nota × peso) ÷ soma(pesos), só com as notas que já
 * saíram. Assim a média parcial mostra como você está indo até agora.
 */
export function courseAverage(grades: GradeLike[]): CourseAverage {
  let points = 0
  let gradedWeight = 0
  let pendingWeight = 0
  for (const g of grades) {
    const w = Number(g.weight)
    if (g.score === null) pendingWeight += w
    else {
      points += Number(g.score) * w
      gradedWeight += w
    }
  }
  return {
    average: gradedWeight > 0 ? round2(points / gradedWeight) : null,
    final: grades.length > 0 && pendingWeight === 0,
    pendingWeight: round2(pendingWeight),
  }
}

/**
 * Nota média que falta tirar nas avaliações sem nota para fechar com a média
 * mínima. null quando não há avaliação pendente. Pode passar de 10 (aí não
 * dá mais) ou ficar em 0 (já está garantido).
 */
export function neededScore(grades: GradeLike[], passing: number): number | null {
  const { pendingWeight } = courseAverage(grades)
  if (pendingWeight === 0) return null
  const total = grades.reduce((s, g) => s + Number(g.weight), 0)
  const points = grades.reduce(
    (s, g) => s + (g.score === null ? 0 : Number(g.score) * Number(g.weight)),
    0,
  )
  return Math.max(0, Math.ceil(((passing * total - points) / pendingWeight) * 100) / 100)
}

export type Situation =
  /** Nenhuma nota ainda. */
  | 'sem-notas'
  /** Notas parciais, média até agora no mínimo ou acima. */
  | 'no-caminho'
  /** Notas parciais, média até agora abaixo do mínimo. */
  | 'atencao'
  /** Todas as notas, média final no mínimo ou acima. */
  | 'aprovada'
  /** Todas as notas, média final abaixo do mínimo. */
  | 'reprovada'

export function situation(grades: GradeLike[], passing: number): Situation {
  const { average, final } = courseAverage(grades)
  if (average === null) return 'sem-notas'
  const ok = average >= passing
  if (final) return ok ? 'aprovada' : 'reprovada'
  return ok ? 'no-caminho' : 'atencao'
}

export const SITUATION_LABELS: Record<Situation, string> = {
  'sem-notas': 'Sem notas',
  'no-caminho': 'No caminho',
  atencao: 'Abaixo da média',
  aprovada: 'Aprovada',
  reprovada: 'Abaixo da média final',
}

/** A média está abaixo do mínimo (parcial ou final): mostra o alerta. */
export const isBelow = (s: Situation) => s === 'atencao' || s === 'reprovada'

/**
 * Texto do alerta, com o que fazer: quanto falta tirar, se ainda dá.
 * null quando a média não está abaixo do mínimo.
 */
export function belowMessage(grades: GradeLike[], passing: number): string | null {
  const s = situation(grades, passing)
  if (!isBelow(s)) return null
  const min = formatScore(passing)
  if (s === 'reprovada') {
    return `A média final ficou abaixo de ${min}. Veja com a coordenação se há recuperação ou exame.`
  }
  const need = neededScore(grades, passing)
  if (need !== null && need <= 10) {
    return `Sua média está abaixo de ${min}. Tirando ${formatScore(need)} em média no que falta, você fecha com ${min}.`
  }
  return `Sua média está abaixo de ${min} e as avaliações que faltam não bastam para alcançar. Vale conversar com o(a) professor(a).`
}

const scoreFormat = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 2,
})

/** 7.5 → "7,5"; 6 → "6,0"; 6.25 → "6,25". */
export const formatScore = (n: number) => scoreFormat.format(n)

/** Lê nota ou peso digitado com vírgula ou ponto ("7,5"). NaN se não for número. */
export function parseDecimal(text: string): number {
  const t = text.trim().replace(',', '.')
  if (!/^\d+(\.\d+)?$/.test(t)) return Number.NaN
  return Number(t)
}

/** Confere uma nota digitada: vazio = ainda não saiu. */
export function parseScore(text: string): { value: number | null } | { error: string } {
  if (!text.trim()) return { value: null }
  const n = parseDecimal(text)
  if (Number.isNaN(n) || n > 10) return { error: 'Use uma nota de 0 a 10.' }
  return { value: Math.round(n * 100) / 100 }
}

/** Confere um peso digitado: precisa ser maior que zero. */
export function parseWeight(text: string): { value: number } | { error: string } {
  const n = parseDecimal(text)
  if (Number.isNaN(n) || n <= 0 || n >= 1000) return { error: 'Use um peso maior que zero.' }
  return { value: Math.round(n * 100) / 100 }
}

// ------------------------------------------------------------------- formulário

export const STATUS_LABELS: Record<CourseStatus, string> = {
  cursando: 'Cursando',
  concluida: 'Concluída',
  trancada: 'Trancada',
}

/** Cores de capa, da paleta do LUNÉ. */
export const COURSE_COLORS = [
  { value: '#E9DDF0', label: 'Lavanda' },
  { value: '#CBD9CD', label: 'Sálvia' },
  { value: '#F0E4BD', label: 'Manteiga' },
  { value: '#E7C7CE', label: 'Rosa antigo' },
  { value: '#C5A9D7', label: 'Lilás' },
  { value: '#D6E2EE', label: 'Céu' },
] as const

export type CourseDraft = {
  name: string
  code: string
  color: string
  teacher: string
  schedule: string
  term: string
  status: CourseStatus
  passing_grade: string
}

export type CourseErrors = Partial<Record<'name' | 'code' | 'passing_grade', string>>

export function validateCourse(d: CourseDraft): CourseErrors {
  const errors: CourseErrors = {}
  if (!d.name.trim()) errors.name = 'Dê um nome para a disciplina.'
  if (d.code.trim().length > 10) errors.code = 'Use uma sigla de até 10 letras.'
  const passing = parseDecimal(d.passing_grade)
  if (Number.isNaN(passing) || passing > 10) errors.passing_grade = 'Use uma média de 0 a 10.'
  return errors
}

/** Sigla automática: "Frameworks Front-end" → "FF"; "Programação Orientada a Objetos" → "POO". */
export function suggestCode(name: string): string {
  const small = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'a', 'o', 'em', 'para'])
  const words = name
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w && !small.has(w.toLowerCase()))
  if (words.length === 0) return ''
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase()
  return words
    .slice(0, 3)
    .map((w) => w[0])
    .join('')
    .toUpperCase()
}

// ------------------------------------------------------------------- caderno

/** 0 → "Nenhuma página"; 1 → "1 página"; 5 → "5 páginas". */
export function pagesLabel(count: number): string {
  if (count === 0) return 'Nenhuma página'
  return count === 1 ? '1 página' : `${count} páginas`
}

/**
 * Quando a última página foi editada, no fuso do aparelho: "Editado hoje",
 * "Editado ontem", "Editado há 3 dias" (até uma semana) ou "Editado em 10/12".
 */
export function lastEditLabel(updatedAt: string | null, now = new Date()): string | null {
  if (!updatedAt) return null
  const edited = todayISO(new Date(updatedAt))
  const days = daysBetween(edited, todayISO(now))
  if (days <= 0) return 'Editado hoje'
  if (days === 1) return 'Editado ontem'
  if (days < 7) return `Editado há ${days} dias`
  const [y, m, d] = edited.split('-')
  return `Editado em ${d}/${m}${y === String(now.getFullYear()) ? '' : `/${y}`}`
}
