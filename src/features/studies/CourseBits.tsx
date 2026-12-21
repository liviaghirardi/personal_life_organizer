import { TriangleAlert } from 'lucide-react'
import type { Course } from '../../lib/db'
import { type Situation, SITUATION_LABELS } from './courses'

/** Cor da situação, sempre com o texto junto (a cor sozinha não basta). */
const SITUATION_STYLE: Record<Situation, string> = {
  'sem-notas': 'bg-line-soft text-muted',
  'no-caminho': 'bg-sage text-[#3f5a45]',
  aprovada: 'bg-sage text-[#3f5a45]',
  atencao: 'bg-rose-dust/60 text-[#7a4552]',
  reprovada: 'bg-rose-dust/60 text-[#7a4552]',
}

export function SituationBadge({ situation }: { situation: Situation }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${SITUATION_STYLE[situation]}`}
    >
      {SITUATION_LABELS[situation]}
    </span>
  )
}

/** Quadradinho com a cor da capa e a sigla. */
export function CourseCover({
  course,
  size = 'md',
}: {
  course: Pick<Course, 'color' | 'code' | 'name'>
  size?: 'md' | 'lg'
}) {
  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center rounded-xl font-display font-semibold text-deep-aubergine ${
        size === 'lg' ? 'size-14 text-lg' : 'size-11 text-sm'
      }`}
      style={{ backgroundColor: course.color }}
    >
      {course.code || course.name.slice(0, 2).toUpperCase()}
    </span>
  )
}

/** Aviso de média abaixo do mínimo. */
export function BelowAlert({ children }: { children: string }) {
  return (
    <p className="flex items-start gap-2 rounded-xl bg-rose-dust/25 px-3 py-2 text-sm text-[#7a4552]">
      <TriangleAlert size={16} strokeWidth={1.8} aria-hidden="true" className="mt-0.5 shrink-0" />
      <span>{children}</span>
    </p>
  )
}
