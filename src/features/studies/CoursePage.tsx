import { ChevronLeft, Pencil, Plus, Trash2 } from 'lucide-react'
import { type FormEvent, type KeyboardEvent, type ReactNode, useId, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import type { Grade } from '../../lib/db'
import { useToast } from '../../ui/useToast'
import type { CourseWithGrades } from './api'
import { nextPosition } from './contest'
import { BelowAlert, CourseCover, SituationBadge } from './CourseBits'
import { CourseForm } from './CourseForm'
import { CourseProperties } from './CourseProperties'
import { DeadlinesSection } from './DeadlinesSection'
import {
  belowMessage,
  courseAverage,
  formatScore,
  neededScore,
  parseScore,
  parseWeight,
  situation,
} from './courses'
import { useCourse, useCreateGrade, useDeleteGrade, useUpdateGrade } from './hooks'
import { MaterialsSection } from './MaterialsSection'
import { NotebookSection } from './NotebookSection'

const card = 'rounded-card border border-line bg-surface'
const cell = 'min-h-11 w-full rounded-lg border border-line bg-surface px-2.5'
const SAVE_ERROR = 'Não deu para salvar agora. Tente de novo.'

export function CoursePage() {
  const { id = '' } = useParams()
  const course = useCourse(id)

  const back = (
    <Link
      to="/estudos"
      className="inline-flex min-h-11 items-center gap-1 text-sm text-muted hover:text-plum"
    >
      <ChevronLeft size={16} strokeWidth={1.8} aria-hidden="true" />
      Faculdade
    </Link>
  )

  if (course.isError) {
    return (
      <section>
        {back}
        <div className={`${card} mt-2 p-5`}>
          <p>Não deu para carregar a disciplina agora.</p>
          <button
            type="button"
            onClick={() => void course.refetch()}
            className="mt-3 min-h-11 font-medium text-plum underline-offset-4 hover:underline"
          >
            Tentar de novo
          </button>
        </div>
      </section>
    )
  }
  if (course.data === undefined) {
    return (
      <p className="text-muted" role="status">
        Carregando a disciplina…
      </p>
    )
  }
  if (course.data === null) {
    return (
      <section>
        {back}
        <h1 className="mt-2 font-display text-2xl font-semibold">Disciplina não encontrada</h1>
        <p className="mt-2 text-muted">Ela pode ter sido excluída.</p>
      </section>
    )
  }
  return <CourseView course={course.data} back={back} />
}

const COURSE_TABS = [
  { id: 'caderno', label: 'Caderno' },
  { id: 'notas', label: 'Notas e prazos' },
  { id: 'materiais', label: 'Materiais' },
] as const
type CourseTab = (typeof COURSE_TABS)[number]['id']

function CourseView({ course, back }: { course: CourseWithGrades; back: ReactNode }) {
  const [editing, setEditing] = useState(false)
  const [params, setParams] = useSearchParams()
  const asked = params.get('aba')
  const active: CourseTab = COURSE_TABS.some((t) => t.id === asked)
    ? (asked as CourseTab)
    : 'caderno'

  function select(tab: CourseTab) {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        if (tab === 'caderno') next.delete('aba')
        else next.set('aba', tab)
        return next
      },
      { replace: true },
    )
  }

  function onTabKey(e: KeyboardEvent<HTMLDivElement>) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return
    e.preventDefault()
    const i = COURSE_TABS.findIndex((t) => t.id === active)
    const next =
      e.key === 'Home'
        ? 0
        : e.key === 'End'
          ? COURSE_TABS.length - 1
          : (i + (e.key === 'ArrowRight' ? 1 : -1) + COURSE_TABS.length) % COURSE_TABS.length
    select(COURSE_TABS[next].id)
    document.getElementById(`disciplina-aba-${COURSE_TABS[next].id}`)?.focus()
  }

  return (
    <section className="flex flex-col gap-5" aria-labelledby="disciplina-titulo">
      <div>
        {back}
        <header className="mt-1 flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <CourseCover course={course} size="lg" />
            <h1
              id="disciplina-titulo"
              className="font-display text-2xl leading-tight font-semibold md:text-3xl"
            >
              {course.name}
            </h1>
          </div>
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="flex min-h-11 items-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-medium hover:bg-lavender-mist"
          >
            <Pencil size={15} strokeWidth={1.6} aria-hidden="true" />
            Editar disciplina
          </button>
        </header>
        <div className="mt-3">
          <CourseProperties course={course} />
        </div>
      </div>

      <div
        role="tablist"
        aria-label="Partes da disciplina"
        onKeyDown={onTabKey}
        className="flex w-fit gap-1 rounded-xl bg-lilac-wash p-[3px]"
      >
        {COURSE_TABS.map((t) => (
          <button
            key={t.id}
            id={`disciplina-aba-${t.id}`}
            type="button"
            role="tab"
            aria-selected={active === t.id}
            aria-controls={`disciplina-painel-${t.id}`}
            tabIndex={active === t.id ? 0 : -1}
            onClick={() => select(t.id)}
            className={`min-h-10 rounded-[9px] px-3.5 text-[13px] whitespace-nowrap ${
              active === t.id
                ? 'bg-surface font-semibold shadow-sm'
                : 'font-medium text-ink-soft hover:text-deep-aubergine'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div
        role="tabpanel"
        id={`disciplina-painel-${active}`}
        aria-labelledby={`disciplina-aba-${active}`}
        className="flex flex-col gap-4"
      >
        {active === 'caderno' ? (
          <NotebookSection courseId={course.id} courseName={course.name} />
        ) : active === 'materiais' ? (
          <MaterialsSection courseId={course.id} />
        ) : (
          <>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-[1fr_2fr] md:items-start">
              <AverageCard course={course} />
              <GradesSection course={course} />
            </div>
            <DeadlinesSection course={course} />
          </>
        )}
      </div>

      {editing && <CourseForm course={course} onClose={() => setEditing(false)} />}
    </section>
  )
}

function AverageCard({ course }: { course: CourseWithGrades }) {
  const passing = Number(course.passing_grade)
  const { average, final } = courseAverage(course.grades)
  const s = situation(course.grades, passing)
  const alert = belowMessage(course.grades, passing)
  const need = neededScore(course.grades, passing)
  return (
    <section className={`${card} flex flex-col gap-3 p-5`} aria-labelledby="media">
      <h2 id="media" className="text-sm text-muted">
        {final ? 'Média final' : 'Média até agora'}
      </h2>
      <div className="flex items-end justify-between gap-3">
        <p className="font-display text-4xl font-semibold text-plum tabular-nums">
          {average === null ? '—' : formatScore(average)}
        </p>
        <SituationBadge situation={s} />
      </div>
      <p className="text-sm text-muted">Média para aprovação: {formatScore(passing)}</p>
      {alert ? (
        <BelowAlert>{alert}</BelowAlert>
      ) : (
        average !== null &&
        need !== null && (
          <p className="text-sm text-muted">
            {need === 0
              ? 'A média já está garantida, mesmo com zero no que falta.'
              : `Para fechar com ${formatScore(passing)}, basta tirar ${formatScore(need)} em média no que falta.`}
          </p>
        )
      )}
    </section>
  )
}

function GradesSection({ course }: { course: CourseWithGrades }) {
  const id = useId()
  const create = useCreateGrade()
  const toast = useToast()
  const [title, setTitle] = useState('')
  const [weight, setWeight] = useState('1')
  const [score, setScore] = useState('')
  const [error, setError] = useState<string | null>(null)

  async function onAdd(e: FormEvent) {
    e.preventDefault()
    const name = title.trim()
    if (!name) {
      setError('Dê um nome para a avaliação, como P1 ou Trabalho.')
      document.getElementById(`${id}-title`)?.focus()
      return
    }
    const w = parseWeight(weight)
    if ('error' in w) {
      setError(w.error)
      document.getElementById(`${id}-weight`)?.focus()
      return
    }
    const s = parseScore(score)
    if ('error' in s) {
      setError(s.error)
      document.getElementById(`${id}-score`)?.focus()
      return
    }
    setError(null)
    try {
      await create.mutateAsync({
        course_id: course.id,
        title: name,
        weight: w.value,
        score: s.value,
        position: nextPosition(course.grades),
      })
      setTitle('')
      setScore('')
      setWeight('1')
      document.getElementById(`${id}-title`)?.focus()
    } catch {
      toast.show(SAVE_ERROR)
    }
  }

  return (
    <section className={`${card} p-5`} aria-labelledby={`${id}-heading`}>
      <h2 id={`${id}-heading`} className="font-display text-lg font-semibold">
        Avaliações
      </h2>
      <p className="mt-0.5 text-sm text-muted">
        Deixe a nota vazia até ela sair. A média usa só as notas lançadas, com o peso de cada uma.
      </p>

      {course.grades.length > 0 && (
        <table className="mt-4 w-full border-separate border-spacing-y-1.5 text-sm">
          <thead>
            <tr className="text-left text-xs text-muted">
              <th scope="col" className="font-normal">
                Avaliação
              </th>
              <th scope="col" className="w-20 font-normal">
                Peso
              </th>
              <th scope="col" className="w-20 font-normal">
                Nota
              </th>
              <th scope="col" className="w-11">
                <span className="sr-only">Ações</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {course.grades.map((g) => (
              <GradeRow key={g.id} grade={g} courseId={course.id} />
            ))}
          </tbody>
        </table>
      )}

      <form
        onSubmit={onAdd}
        noValidate
        aria-label="Nova avaliação"
        className="mt-4 flex flex-col gap-2 border-t border-line-soft pt-4"
      >
        <div className="grid grid-cols-[1fr_5rem_5rem] gap-2">
          <label className="flex flex-col gap-1 text-xs text-muted">
            Nova avaliação
            <input
              id={`${id}-title`}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={100}
              placeholder="Ex.: P1"
              className={`${cell} text-base text-deep-aubergine md:text-sm`}
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-muted">
            Peso
            <input
              id={`${id}-weight`}
              inputMode="decimal"
              value={weight}
              onChange={(e) => setWeight(e.target.value)}
              maxLength={6}
              className={`${cell} text-base text-deep-aubergine md:text-sm`}
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-muted">
            Nota
            <input
              id={`${id}-score`}
              inputMode="decimal"
              value={score}
              onChange={(e) => setScore(e.target.value)}
              maxLength={5}
              placeholder="—"
              className={`${cell} text-base text-deep-aubergine md:text-sm`}
            />
          </label>
        </div>
        {error && (
          <p role="alert" className="text-sm text-plum">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={create.isPending}
          className="flex min-h-11 items-center justify-center gap-2 self-end rounded-xl bg-plum px-4 text-sm font-medium text-on-accent hover:bg-deep-aubergine disabled:opacity-60"
        >
          <Plus size={16} strokeWidth={2} aria-hidden="true" />
          Adicionar
        </button>
      </form>
    </section>
  )
}

/** Uma avaliação: cada campo salva ao sair dele, se mudou e é válido. */
function GradeRow({ grade, courseId }: { grade: Grade; courseId: string }) {
  const id = useId()
  const update = useUpdateGrade(courseId)
  const remove = useDeleteGrade()
  const toast = useToast()
  const [title, setTitle] = useState(grade.title)
  const [weight, setWeight] = useState(formatScore(Number(grade.weight)))
  const [score, setScore] = useState(grade.score === null ? '' : formatScore(Number(grade.score)))
  const [error, setError] = useState<{ field: 'title' | 'weight' | 'score'; text: string } | null>(
    null,
  )

  function save(changes: Partial<Pick<Grade, 'title' | 'weight' | 'score'>>) {
    setError(null)
    update.mutate({ id: grade.id, changes }, { onError: () => toast.show(SAVE_ERROR) })
  }

  function onTitleBlur() {
    const t = title.trim()
    if (!t) {
      setTitle(grade.title)
      return
    }
    if (t !== grade.title) save({ title: t })
  }

  function onWeightBlur() {
    const w = parseWeight(weight)
    if ('error' in w) return setError({ field: 'weight', text: w.error })
    setWeight(formatScore(w.value))
    if (w.value !== Number(grade.weight)) save({ weight: w.value })
    else setError(null)
  }

  function onScoreBlur() {
    const s = parseScore(score)
    if ('error' in s) return setError({ field: 'score', text: s.error })
    setScore(s.value === null ? '' : formatScore(s.value))
    const current = grade.score === null ? null : Number(grade.score)
    if (s.value !== current) save({ score: s.value })
    else setError(null)
  }

  function onDelete() {
    remove.mutate(grade.id, {
      onSuccess: () => toast.show(`${grade.title} excluída.`),
      onError: () => toast.show('Não deu para excluir agora. Tente de novo.'),
    })
  }

  const errorId = `${id}-error`
  const invalid = (field: 'weight' | 'score') =>
    error?.field === field ? { 'aria-invalid': true, 'aria-describedby': errorId } : {}

  return (
    <>
      <tr>
        <td>
          <input
            aria-label="Nome da avaliação"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={onTitleBlur}
            maxLength={100}
            className={`${cell} text-base md:text-sm`}
          />
        </td>
        <td>
          <input
            aria-label={`Peso de ${grade.title}`}
            inputMode="decimal"
            value={weight}
            onChange={(e) => setWeight(e.target.value)}
            onBlur={onWeightBlur}
            maxLength={6}
            className={`${cell} text-base tabular-nums md:text-sm`}
            {...invalid('weight')}
          />
        </td>
        <td>
          <input
            aria-label={`Nota de ${grade.title}`}
            inputMode="decimal"
            value={score}
            onChange={(e) => setScore(e.target.value)}
            onBlur={onScoreBlur}
            maxLength={5}
            placeholder="—"
            className={`${cell} text-base tabular-nums md:text-sm`}
            {...invalid('score')}
          />
        </td>
        <td>
          <button
            type="button"
            onClick={onDelete}
            disabled={remove.isPending}
            aria-label={`Excluir ${grade.title}`}
            className="flex size-11 items-center justify-center rounded-lg text-muted hover:bg-porcelain hover:text-plum"
          >
            <Trash2 size={16} strokeWidth={1.6} aria-hidden="true" />
          </button>
        </td>
      </tr>
      {error && (
        <tr>
          <td colSpan={4}>
            <p id={errorId} role="alert" className="text-sm text-plum">
              {error.text}
            </p>
          </td>
        </tr>
      )}
    </>
  )
}
