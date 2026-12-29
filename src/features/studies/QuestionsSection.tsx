import { Check, Minus, Plus, X } from 'lucide-react'
import { type FormEvent, useId, useState } from 'react'
import type { ISODate } from '../../lib/dates'
import { useToast } from '../../ui/useToast'
import type { ContestDetail } from './api'
import { shortDate } from './contest'
import { useDeleteQuestionLog, useLogQuestions, useQuestionLogs } from './hooks'
import { byDate, bySubject, LEVEL_LABELS, levelFor, type Score, score } from './questions'

const card = 'rounded-card border border-line bg-surface'
const SAVE_ERROR = 'Não deu para salvar agora. Tente de novo.'
const HISTORY_SHOWN = 7

/** Cor de desempenho, sempre com o texto junto (a cor sozinha não basta). */
const LEVEL_STYLE = {
  otimo: 'bg-sage text-sage-ink',
  bom: 'bg-butter text-butter-ink',
  reforcar: 'bg-rose-dust/60 text-rose-ink',
} as const

function ScoreBadge({ score: s }: { score: Score }) {
  if (s.percent === null) return <span className="text-xs text-muted">Sem questões</span>
  const level = levelFor(s.percent)
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap tabular-nums ${LEVEL_STYLE[level]}`}
    >
      {s.percent}%<span className="font-normal">· {LEVEL_LABELS[level]}</span>
    </span>
  )
}

export function QuestionsSection({ contest, today }: { contest: ContestDetail; today: ISODate }) {
  const subjects = contest.contest_subjects
  const logs = useQuestionLogs(
    contest.id,
    subjects.map((s) => s.id),
  )
  const log = useLogQuestions(contest.id)
  const remove = useDeleteQuestionLog(contest.id)
  const toast = useToast()
  const [lastId, setLastId] = useState<string | null>(null)
  const [batchOpen, setBatchOpen] = useState(false)
  const [showAllHistory, setShowAllHistory] = useState(false)

  if (subjects.length === 0) return null
  const list = logs.data ?? []
  const total = score(list)
  const perSubject = bySubject(subjects, list)
  const history = byDate(list)
  const shownHistory = showAllHistory ? history : history.slice(0, HISTORY_SHOWN)

  async function quick(subjectId: string, correct: boolean) {
    try {
      const created = await log.mutateAsync({
        subject_id: subjectId,
        logged_on: today,
        correct: correct ? 1 : 0,
        wrong: correct ? 0 : 1,
      })
      // Sem internet, o registro ainda vai ser enviado: não dá para desfazer.
      setLastId(created?.id ?? null)
    } catch {
      toast.show(SAVE_ERROR)
    }
  }

  function undo() {
    if (!lastId) return
    remove.mutate(lastId, {
      onSuccess: () => toast.show('Último registro desfeito.'),
      onError: () => toast.show(SAVE_ERROR),
    })
    setLastId(null)
  }

  return (
    <section aria-labelledby="questoes" className={`${card} p-5`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="questoes" className="font-display text-lg font-semibold">
            Questões
          </h2>
          <p className="mt-0.5 text-sm text-muted">
            {total.total === 0
              ? 'Registre cada questão resolvida: acertou ou errou.'
              : `${total.correct} de ${total.total} acertadas no total`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {total.percent !== null && <ScoreBadge score={total} />}
          {lastId && (
            <button
              type="button"
              onClick={undo}
              className="min-h-10 rounded-lg px-3 text-sm font-medium text-plum hover:bg-lavender-mist"
            >
              Desfazer
            </button>
          )}
        </div>
      </div>

      {logs.isError ? (
        <p className="mt-4 text-sm">
          Não deu para carregar as questões.{' '}
          <button
            type="button"
            onClick={() => void logs.refetch()}
            className="font-medium text-plum underline-offset-4 hover:underline"
          >
            Tentar de novo
          </button>
        </p>
      ) : (
        <ul className="mt-3">
          {perSubject.map(({ subject, score: s }) => (
            <li
              key={subject.id}
              className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line-soft py-3"
            >
              <div className="min-w-[13rem] flex-1">
                <p className="font-medium">{subject.name}</p>
                <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted">
                  <ScoreBadge score={s} />
                  {s.total > 0 && (
                    <span className="tabular-nums">
                      {s.correct} acertos · {s.wrong} erros
                    </span>
                  )}
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => quick(subject.id, true)}
                  aria-label={`Acertei uma questão de ${subject.name}`}
                  className="flex min-h-11 items-center gap-1.5 rounded-xl border border-sage-line bg-sage-wash-soft px-3 text-sm font-medium text-sage-ink hover:bg-sage"
                >
                  <Check size={15} strokeWidth={2.2} aria-hidden="true" />
                  Acertei
                </button>
                <button
                  type="button"
                  onClick={() => quick(subject.id, false)}
                  aria-label={`Errei uma questão de ${subject.name}`}
                  className="flex min-h-11 items-center gap-1.5 rounded-xl border border-line bg-surface px-3 text-sm font-medium hover:bg-porcelain"
                >
                  <X size={15} strokeWidth={2.2} aria-hidden="true" />
                  Errei
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <div className="border-t border-line-soft pt-3">
        <button
          type="button"
          onClick={() => setBatchOpen((v) => !v)}
          aria-expanded={batchOpen}
          className="flex min-h-11 items-center gap-1.5 text-sm font-medium text-plum"
        >
          {batchOpen ? (
            <Minus size={15} strokeWidth={2} aria-hidden="true" />
          ) : (
            <Plus size={15} strokeWidth={2} aria-hidden="true" />
          )}
          Registrar várias de uma vez
        </button>
        {batchOpen && (
          <BatchForm
            contest={contest}
            today={today}
            onLogged={(id) => {
              setLastId(id)
              setBatchOpen(false)
            }}
          />
        )}
      </div>

      {history.length > 0 && (
        <div className="mt-4">
          <h3 className="text-sm font-semibold">Histórico</h3>
          <table className="mt-2 w-full text-left text-sm">
            <thead>
              <tr className="text-xs text-muted">
                <th scope="col" className="py-1.5 font-normal">
                  Data
                </th>
                <th scope="col" className="py-1.5 text-right font-normal">
                  Acertos
                </th>
                <th scope="col" className="py-1.5 text-right font-normal">
                  Erros
                </th>
                <th scope="col" className="py-1.5 text-right font-normal">
                  Desempenho
                </th>
              </tr>
            </thead>
            <tbody>
              {shownHistory.map((d) => (
                <tr key={d.date} className="border-t border-line-soft">
                  <th scope="row" className="py-2 font-normal tabular-nums">
                    {d.date === today ? 'Hoje' : shortDate(d.date).slice(0, 5)}
                  </th>
                  <td className="py-2 text-right tabular-nums">{d.correct}</td>
                  <td className="py-2 text-right tabular-nums">{d.wrong}</td>
                  <td className="py-2 text-right">
                    <ScoreBadge score={d} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {history.length > HISTORY_SHOWN && (
            <button
              type="button"
              onClick={() => setShowAllHistory((v) => !v)}
              aria-expanded={showAllHistory}
              className="mt-1 min-h-11 text-sm font-medium text-plum underline-offset-4 hover:underline"
            >
              {showAllHistory ? 'Mostrar menos' : `Ver todos os ${history.length} dias`}
            </button>
          )}
        </div>
      )}
    </section>
  )
}

function BatchForm({
  contest,
  today,
  onLogged,
}: {
  contest: ContestDetail
  today: ISODate
  onLogged: (id: string | null) => void
}) {
  const id = useId()
  const [subjectId, setSubjectId] = useState(contest.contest_subjects[0]?.id ?? '')
  const [correct, setCorrect] = useState('')
  const [wrong, setWrong] = useState('')
  const [date, setDate] = useState(today)
  const [source, setSource] = useState('')
  const [error, setError] = useState<string | null>(null)
  const log = useLogQuestions(contest.id)
  const toast = useToast()

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const c = Number(correct || 0)
    const w = Number(wrong || 0)
    if (!Number.isInteger(c) || !Number.isInteger(w) || c < 0 || w < 0) {
      setError('Use números inteiros, a partir de zero.')
      return
    }
    if (c + w === 0) {
      setError('Informe pelo menos uma questão, certa ou errada.')
      return
    }
    if (!date) {
      setError('Escolha o dia.')
      return
    }
    setError(null)
    try {
      const created = await log.mutateAsync({
        subject_id: subjectId,
        logged_on: date,
        correct: c,
        wrong: w,
        source: source.trim() || null,
      })
      toast.show(`${c + w} ${c + w === 1 ? 'questão registrada' : 'questões registradas'}.`)
      onLogged(created?.id ?? null)
    } catch {
      setError(SAVE_ERROR)
    }
  }

  const field = 'min-h-11 w-full rounded-xl border border-line bg-surface px-3'
  return (
    <form
      onSubmit={onSubmit}
      noValidate
      aria-label="Registrar várias questões"
      className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2"
    >
      <div className="flex flex-col gap-1.5 sm:col-span-2">
        <label htmlFor={`${id}-materia`} className="text-sm text-muted">
          Matéria
        </label>
        <select
          id={`${id}-materia`}
          value={subjectId}
          onChange={(e) => setSubjectId(e.target.value)}
          className={field}
        >
          {contest.contest_subjects.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${id}-acertos`} className="text-sm text-muted">
          Acertos
        </label>
        <input
          id={`${id}-acertos`}
          type="number"
          inputMode="numeric"
          min={0}
          max={10000}
          value={correct}
          onChange={(e) => setCorrect(e.target.value)}
          className={field}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${id}-erros`} className="text-sm text-muted">
          Erros
        </label>
        <input
          id={`${id}-erros`}
          type="number"
          inputMode="numeric"
          min={0}
          max={10000}
          value={wrong}
          onChange={(e) => setWrong(e.target.value)}
          className={field}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${id}-dia`} className="text-sm text-muted">
          Dia
        </label>
        <input
          id={`${id}-dia`}
          type="date"
          value={date}
          max={today}
          onChange={(e) => setDate(e.target.value)}
          className={field}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${id}-origem`} className="text-sm text-muted">
          De onde <span className="text-muted">(opcional)</span>
        </label>
        <input
          id={`${id}-origem`}
          value={source}
          onChange={(e) => setSource(e.target.value)}
          maxLength={200}
          placeholder="Ex.: simulado Vunesp"
          className={field}
        />
      </div>
      {error && (
        <p role="alert" className="text-sm text-plum sm:col-span-2">
          {error}
        </p>
      )}
      <div className="flex justify-end sm:col-span-2">
        <button
          type="submit"
          disabled={log.isPending}
          className="min-h-11 rounded-xl bg-plum px-5 text-sm font-medium text-on-accent hover:bg-deep-aubergine disabled:opacity-60"
        >
          Registrar
        </button>
      </div>
    </form>
  )
}
