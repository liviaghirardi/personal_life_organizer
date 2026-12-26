import { useId, useState } from 'react'
import type { Course, CourseChanges, CourseStatus } from '../../lib/db'
import { useToast } from '../../ui/useToast'
import { STATUS_LABELS } from './courses'
import { useUpdateCourse } from './hooks'

const inline =
  'min-h-9 w-full rounded-lg border border-transparent bg-transparent px-1.5 placeholder:text-muted/60 hover:border-line focus:border-line focus:bg-surface'

type TextKey = 'teacher' | 'schedule' | 'term'

/**
 * Propriedades da disciplina, editáveis no lugar (como no Notion): cada
 * campo salva ao sair dele; o status salva ao escolher.
 */
export function CourseProperties({ course }: { course: Course }) {
  const update = useUpdateCourse()
  const toast = useToast()

  function save(changes: CourseChanges, revert: () => void) {
    update.mutate(
      { id: course.id, changes },
      {
        onError: () => {
          revert()
          toast.show('Não deu para salvar agora. Tente de novo.')
        },
      },
    )
  }

  return (
    <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2 lg:grid-cols-4">
      <TextProperty
        course={course}
        field="teacher"
        label="Professor(a)"
        placeholder="Nome"
        save={save}
      />
      <TextProperty
        course={course}
        field="schedule"
        label="Horário"
        placeholder="Ex.: Seg e Qua, 19h"
        save={save}
      />
      <TextProperty
        course={course}
        field="term"
        label="Semestre"
        placeholder="Ex.: 2027.1"
        save={save}
      />
      <StatusProperty course={course} save={save} />
    </dl>
  )
}

const MAX: Record<TextKey, number> = { teacher: 200, schedule: 200, term: 50 }

function TextProperty({
  course,
  field,
  label,
  placeholder,
  save,
}: {
  course: Course
  field: TextKey
  label: string
  placeholder: string
  save: (changes: CourseChanges, revert: () => void) => void
}) {
  const id = useId()
  const saved = course[field] ?? ''
  const [value, setValue] = useState(saved)
  const [lastSaved, setLastSaved] = useState(saved)
  // Mudou fora daqui (ex.: pelo formulário): mostra o valor novo.
  if (saved !== lastSaved) {
    setLastSaved(saved)
    setValue(saved)
  }

  function onBlur() {
    const next = value.trim()
    if (next === saved) {
      setValue(saved)
      return
    }
    setValue(next)
    save({ [field]: next || null }, () => setValue(saved))
  }

  return (
    <div className="flex items-center gap-2">
      <dt className="w-24 shrink-0">
        <label htmlFor={id} className="text-muted">
          {label}
        </label>
      </dt>
      <dd className="min-w-0 flex-1">
        <input
          id={id}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onBlur={onBlur}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
            if (e.key === 'Escape') {
              setValue(saved)
              requestAnimationFrame(() => e.currentTarget?.blur())
            }
          }}
          maxLength={MAX[field]}
          placeholder={placeholder}
          className={inline}
        />
      </dd>
    </div>
  )
}

function StatusProperty({
  course,
  save,
}: {
  course: Course
  save: (changes: CourseChanges, revert: () => void) => void
}) {
  const id = useId()
  const [value, setValue] = useState(course.status)
  const [lastSaved, setLastSaved] = useState(course.status)
  if (course.status !== lastSaved) {
    setLastSaved(course.status)
    setValue(course.status)
  }
  return (
    <div className="flex items-center gap-2">
      <dt className="w-24 shrink-0">
        <label htmlFor={id} className="text-muted">
          Status
        </label>
      </dt>
      <dd className="min-w-0 flex-1">
        <select
          id={id}
          value={value}
          onChange={(e) => {
            const next = e.target.value as CourseStatus
            const previous = value
            setValue(next)
            save({ status: next }, () => setValue(previous))
          }}
          className={inline}
        >
          {Object.entries(STATUS_LABELS).map(([v, label]) => (
            <option key={v} value={v}>
              {label}
            </option>
          ))}
        </select>
      </dd>
    </div>
  )
}
