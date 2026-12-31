import { TriangleAlert } from 'lucide-react'
import type { Course } from '../../lib/db'
import { type BadgeTone, Badge } from '../../ui/Badge'
import { type Situation, SITUATION_LABELS } from './courses'

/** Cor da situação, sempre com o texto junto (a cor sozinha não basta). */
const SITUATION_STYLE: Record<Situation, BadgeTone> = {
  'sem-notas': 'neutral',
  'no-caminho': 'sage',
  aprovada: 'sage',
  atencao: 'rose',
  reprovada: 'rose',
}

export function SituationBadge({ situation }: { situation: Situation }) {
  return <Badge tone={SITUATION_STYLE[situation]}>{SITUATION_LABELS[situation]}</Badge>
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
      className={`flex shrink-0 items-center justify-center rounded-xl font-display font-semibold text-on-cover ${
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
    <p className="flex items-start gap-2 rounded-xl bg-rose-dust/25 px-3 py-2 text-sm text-rose-ink">
      <TriangleAlert size={16} strokeWidth={1.8} aria-hidden="true" className="mt-0.5 shrink-0" />
      <span>{children}</span>
    </p>
  )
}
