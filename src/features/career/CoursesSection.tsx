import { FileText, Pencil, Plus, Share } from 'lucide-react'
import { useState } from 'react'
import type { ISODate } from '../../lib/dates'
import type { CareerCourse } from '../../lib/db'
import { openInNewTab } from '../../lib/openInNewTab'
import { useToast } from '../../ui/useToast'
import { ProgressBar } from '../studies/ProgressBar'
import { certificateUrl } from './api'
import { CourseForm } from './CourseForm'
import { isDone, sortCourses } from './courses'
import { ExportCoursesDialog } from './ExportCoursesDialog'
import { shortDate } from './feedbacks'
import { useCareerCourses } from './hooks'

type Open = { kind: 'form'; course?: CareerCourse } | { kind: 'export' }

const headerButton =
  'flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm text-plum hover:bg-porcelain'

/** Cursos da carreira: progresso, certificado e exportação para o currículo. */
export function CoursesSection({ today }: { today: ISODate }) {
  const courses = useCareerCourses()
  const [open, setOpen] = useState<Open | null>(null)
  const list = sortCourses(courses.data ?? [])

  return (
    <section
      aria-labelledby="cursos-carreira-titulo"
      className="rounded-card border border-line bg-surface p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <h2 id="cursos-carreira-titulo" className="font-display text-base font-semibold">
          Cursos e certificados
        </h2>
        {list.length > 0 && (
          <div className="flex flex-wrap">
            <button
              type="button"
              onClick={() => setOpen({ kind: 'export' })}
              className={headerButton}
            >
              <Share size={16} strokeWidth={1.8} aria-hidden="true" />
              Exportar
            </button>
            <button
              type="button"
              onClick={() => setOpen({ kind: 'form' })}
              className={headerButton}
            >
              <Plus size={16} strokeWidth={2} aria-hidden="true" />
              Novo curso
            </button>
          </div>
        )}
      </div>

      {courses.isError ? (
        <div className="mt-3 text-sm">
          <p>Não deu para carregar seus cursos agora.</p>
          <button
            type="button"
            onClick={() => void courses.refetch()}
            className="mt-3 min-h-11 rounded-xl border border-line px-4 hover:border-soft-lilac"
          >
            Tentar de novo
          </button>
        </div>
      ) : courses.isPending ? (
        <p className="mt-3 text-muted">Carregando…</p>
      ) : list.length === 0 ? (
        <div className="mt-3 text-sm text-muted">
          <p>
            Guarde os cursos que contam para sua carreira, com o certificado junto. Quando precisar,
            exporte a lista pronta para o currículo.
          </p>
          <button
            type="button"
            onClick={() => setOpen({ kind: 'form' })}
            className="mt-3 min-h-11 rounded-xl border border-line px-4 text-plum hover:border-soft-lilac"
          >
            Cadastrar o primeiro
          </button>
        </div>
      ) : (
        <ul className="mt-2">
          {list.map((c) => (
            <CourseRow key={c.id} course={c} onEdit={() => setOpen({ kind: 'form', course: c })} />
          ))}
        </ul>
      )}

      {open?.kind === 'form' && (
        <CourseForm course={open.course} today={today} onClose={() => setOpen(null)} />
      )}
      {open?.kind === 'export' && (
        <ExportCoursesDialog courses={list} onClose={() => setOpen(null)} />
      )}
    </section>
  )
}

function CourseRow({ course: c, onEdit }: { course: CareerCourse; onEdit: () => void }) {
  const toast = useToast()
  const [opening, setOpening] = useState(false)
  const details = [c.institution, c.hours && `${c.hours} h`].filter(Boolean).join(' · ')

  async function openCertificate(path: string) {
    setOpening(true)
    try {
      await openInNewTab(() => certificateUrl(path))
    } catch {
      toast.show('Não deu para abrir o certificado agora. Tente de novo.')
    } finally {
      setOpening(false)
    }
  }

  return (
    <li
      aria-labelledby={`curso-${c.id}`}
      className="flex gap-3 border-b border-line-soft py-3 last:border-b-0"
    >
      <div className="min-w-0 flex-1">
        <h3 id={`curso-${c.id}`} className="font-medium break-words">
          {c.name}
        </h3>
        {details && <p className="text-sm text-muted">{details}</p>}
        {isDone(c) ? (
          <p className="mt-1 text-sm text-plum">
            Concluído{c.completed_on && ` em ${shortDate(c.completed_on)}`}
          </p>
        ) : (
          <div className="mt-2 max-w-sm">
            <ProgressBar
              progress={{ done: c.progress, total: 100, percent: c.progress }}
              label="Em andamento"
            />
          </div>
        )}
        {c.certificate_path && (
          <button
            type="button"
            onClick={() => void openCertificate(c.certificate_path ?? '')}
            disabled={opening}
            aria-label={`Ver certificado de ${c.name}`}
            className="mt-1 flex min-h-11 items-center gap-1.5 text-sm text-plum hover:underline disabled:opacity-60"
          >
            <FileText size={16} strokeWidth={1.6} aria-hidden="true" />
            Ver certificado
          </button>
        )}
      </div>
      <button
        type="button"
        onClick={onEdit}
        aria-label={`Editar ${c.name}`}
        className="flex size-11 shrink-0 items-center justify-center rounded-xl text-muted hover:bg-porcelain"
      >
        <Pencil size={16} strokeWidth={1.6} aria-hidden="true" />
      </button>
    </li>
  )
}
