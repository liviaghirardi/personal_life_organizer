import { Copy, Download } from 'lucide-react'
import { useId, useState } from 'react'
import { downloadFile } from '../../lib/download'
import type { CareerCourse } from '../../lib/db'
import { Button } from '../../ui/Button'
import { Checkbox } from '../../ui/Checkbox'
import { Dialog } from '../../ui/Dialog'
import { field } from '../../ui/styles'
import { useToast } from '../../ui/useToast'
import { exportCourses, type ExportFormat, isDone } from './courses'

const FORMATS: { id: ExportFormat; label: string }[] = [
  { id: 'texto', label: 'Texto' },
  { id: 'markdown', label: 'Markdown' },
]

/** Lista de cursos pronta para colar no currículo ou baixar. */
export function ExportCoursesDialog({
  courses,
  onClose,
}: {
  courses: CareerCourse[]
  onClose: () => void
}) {
  const id = useId()
  const [format, setFormat] = useState<ExportFormat>('texto')
  // Sem nenhum concluído, já começa mostrando os que estão em andamento.
  const [ongoing, setOngoing] = useState(() => !courses.some(isDone))
  const toast = useToast()
  const text = exportCourses(courses, format, ongoing)

  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      toast.show('Lista copiada.')
    } catch {
      toast.show('Não deu para copiar. Selecione o texto e copie.')
    }
  }

  function download() {
    const md = format === 'markdown'
    const type = md ? 'text/markdown;charset=utf-8' : 'text/plain;charset=utf-8'
    downloadFile(md ? 'cursos.md' : 'cursos.txt', text, type)
  }

  return (
    <Dialog title="Exportar para o currículo" onClose={onClose}>
      <div className="flex flex-col gap-4">
        <fieldset className="flex gap-5">
          <legend className="mb-1 text-sm text-muted">Formato</legend>
          {FORMATS.map((f) => (
            <label key={f.id} className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
              <input
                type="radio"
                name={`${id}-format`}
                checked={format === f.id}
                onChange={() => setFormat(f.id)}
                className="size-5 accent-plum"
              />
              {f.label}
            </label>
          ))}
        </fieldset>
        <label className="flex min-h-11 w-fit cursor-pointer items-center gap-2 text-sm">
          <Checkbox checked={ongoing} onChange={(e) => setOngoing(e.target.checked)} size="md" />
          Incluir cursos em andamento
        </label>
        <textarea
          readOnly
          aria-label="Lista de cursos"
          value={text}
          rows={8}
          placeholder="Nenhum curso concluído ainda."
          className={`${field} py-2 text-sm`}
        />
        <div className="flex flex-wrap justify-end gap-2">
          <Button onClick={download} disabled={!text} variant="secondary">
            <Download size={16} strokeWidth={1.6} aria-hidden="true" />
            Baixar
          </Button>
          <Button onClick={() => void copy()} disabled={!text} size="lg">
            <Copy size={16} strokeWidth={1.6} aria-hidden="true" />
            Copiar
          </Button>
        </div>
      </div>
    </Dialog>
  )
}
