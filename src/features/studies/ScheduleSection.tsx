import { CalendarClock, CalendarDays, Download, Settings2, Undo2 } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { CSV_TYPE } from '../../lib/csv'
import type { ISODate } from '../../lib/dates'
import { downloadFile } from '../../lib/download'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { buttonClass } from '../../ui/styles'
import { useToast } from '../../ui/useToast'
import type { AdjustMode, ContestDetail } from './api'
import { AdjustScheduleDialog } from './AdjustScheduleDialog'
import { useLastAdjustment, useUndoAdjustment } from './hooks'
import { dayText, durationText, MODE_LABELS, planSummary, scheduleCoverage } from './schedule'
import { scheduleCsv, scheduleFileName } from './scheduleExport'
import { scheduleRows } from './scheduleRows'
import { StudyPlanDialog } from './StudyPlanDialog'

/** Cronograma do concurso: plano da semana, reajuste e desfazer. */
export function ScheduleSection({ contest, today }: { contest: ContestDetail; today: ISODate }) {
  const [planOpen, setPlanOpen] = useState(false)
  const [adjustOpen, setAdjustOpen] = useState(false)
  const last = useLastAdjustment(contest.id)
  const undo = useUndoAdjustment()
  const toast = useToast()
  const coverage = scheduleCoverage(contest)

  const lastAdjustment = last.data ?? null

  function onUndo() {
    if (!lastAdjustment) return
    undo.mutate(lastAdjustment.id, {
      onSuccess: () => toast.show('Reajuste desfeito. As datas voltaram.'),
      onError: () => toast.show('Não deu para desfazer agora. Tente de novo.'),
    })
  }

  function onExport() {
    const rows = scheduleRows(contest, today)
    if (rows.length === 0) {
      toast.show('Ainda não há tópicos para exportar. Adicione os do edital.')
      return
    }
    downloadFile(scheduleFileName(contest.name, today), scheduleCsv(rows), CSV_TYPE)
    toast.show('Cronograma exportado. Abra no Excel ou no Google Planilhas.')
  }

  return (
    <Card aria-labelledby="cronograma" as="section" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="cronograma" className="font-display text-lg font-semibold">
            Cronograma
          </h2>
          <p className="mt-0.5 text-sm text-muted">
            {planSummary(contest.study_minutes, contest.topic_minutes)} ·{' '}
            {durationText(contest.topic_minutes)} por tópico
          </p>
        </div>
        <Button onClick={() => setPlanOpen(true)} variant="secondary">
          <Settings2 size={15} strokeWidth={1.6} aria-hidden="true" />
          Plano de estudo
        </Button>
      </div>

      <p className="text-sm">
        {coverage.pending === 0
          ? 'Todos os tópicos já foram estudados.'
          : coverage.planned === 0
            ? 'Nenhum tópico tem dia na agenda ainda. Use “Redistribuir até a prova” para montar o cronograma.'
            : `${coverage.planned} de ${coverage.pending} tópicos que faltam já têm dia na agenda.`}
      </p>

      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={() => setAdjustOpen(true)}>
          <CalendarClock size={16} strokeWidth={1.6} aria-hidden="true" />
          Reajustar cronograma
        </Button>
        <Link
          to={`/estudos/cronograma?concurso=${contest.id}`}
          className={buttonClass({ variant: 'secondary' })}
        >
          <CalendarDays size={16} strokeWidth={1.6} aria-hidden="true" />
          Ver a semana
        </Link>
        <Button onClick={onExport} variant="secondary">
          <Download size={16} strokeWidth={1.6} aria-hidden="true" />
          Exportar cronograma
        </Button>
      </div>

      {lastAdjustment && (
        <div className="flex flex-wrap items-center gap-x-2 border-t border-line-soft pt-3 text-sm">
          <span className="text-muted">
            Último reajuste: {MODE_LABELS[lastAdjustment.mode as AdjustMode] ?? lastAdjustment.mode}
            , {dayText(localDay(lastAdjustment.created_at))}.
          </span>
          <button
            type="button"
            onClick={onUndo}
            disabled={undo.isPending}
            aria-label="Desfazer último reajuste"
            className="flex min-h-11 items-center gap-1.5 rounded-xl px-2 font-medium text-plum hover:bg-lavender-mist disabled:opacity-60"
          >
            <Undo2 size={15} strokeWidth={1.8} aria-hidden="true" />
            Desfazer
          </button>
        </div>
      )}

      {planOpen && <StudyPlanDialog contest={contest} onClose={() => setPlanOpen(false)} />}
      {adjustOpen && (
        <AdjustScheduleDialog
          contest={contest}
          today={today}
          onClose={() => setAdjustOpen(false)}
        />
      )}
    </Card>
  )
}

/** Dia (no fuso do aparelho) de um instante. */
function localDay(timestamp: string): ISODate {
  const d = new Date(timestamp)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
