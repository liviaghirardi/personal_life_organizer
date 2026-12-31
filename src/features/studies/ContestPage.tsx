import { Check, ChevronDown, ChevronLeft, ExternalLink, Pencil, Trash2 } from 'lucide-react'
import { type FormEvent, type KeyboardEvent, type ReactNode, useId, useState } from 'react'
import { Link, useParams } from 'react-router'
import { todayISO } from '../../lib/dates'
import { celebrate } from '../../ui/celebrate'
import { useToast } from '../../ui/useToast'
import type { ContestDetail, SubjectWithTopics } from './api'
import {
  contestProgress,
  countdown,
  nextPosition,
  parseTopicList,
  progress,
  REVIEW_INTERVALS,
  reviewRows,
  type ReviewStatus,
  shortDate,
} from './contest'
import { ContestForm } from './ContestForm'
import {
  useContest,
  useCreateSubject,
  useCreateTopics,
  useDeleteSubject,
  useDeleteTopic,
  useRenameSubject,
  useRenameTopic,
  useSetTopicStudied,
  useToggleReview,
} from './hooks'
import { ProgressBar } from './ProgressBar'
import { QuestionsSection } from './QuestionsSection'
import { plannedFor } from './schedule'
import { ScheduleSection } from './ScheduleSection'

const card = 'rounded-card border border-line bg-surface'
const iconButton =
  'flex size-9 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-porcelain hover:text-plum'
const SAVE_ERROR = 'Não deu para salvar agora. Tente de novo.'

function isDuplicate(err: unknown) {
  return typeof err === 'object' && err !== null && (err as { code?: string }).code === '23505'
}

export function ContestPage() {
  const { id = '' } = useParams()
  const contest = useContest(id)

  const back = (
    <Link
      to="/estudos?aba=concursos"
      className="inline-flex min-h-11 items-center gap-1 text-sm text-muted hover:text-plum"
    >
      <ChevronLeft size={16} strokeWidth={1.8} aria-hidden="true" />
      Concursos
    </Link>
  )

  if (contest.isError) {
    return (
      <section>
        {back}
        <div className={`${card} mt-2 p-5`}>
          <p>Não deu para carregar o concurso agora.</p>
          <button
            type="button"
            onClick={() => void contest.refetch()}
            className="mt-3 min-h-11 font-medium text-plum underline-offset-4 hover:underline"
          >
            Tentar de novo
          </button>
        </div>
      </section>
    )
  }
  if (contest.data === undefined) {
    return (
      <p className="text-muted" role="status">
        Carregando o concurso…
      </p>
    )
  }
  if (contest.data === null) {
    return (
      <section>
        {back}
        <h1 className="mt-2 font-display text-2xl font-semibold">Concurso não encontrado</h1>
        <p className="mt-2 text-muted">Ele pode ter sido excluído.</p>
      </section>
    )
  }
  return <ContestView contest={contest.data} back={back} />
}

function ContestView({ contest, back }: { contest: ContestDetail; back: ReactNode }) {
  const [editing, setEditing] = useState(false)
  const [today] = useState(() => todayISO())
  // Matérias abertas; uma nova matéria já abre para receber tópicos.
  const [open, setOpen] = useState<Set<string>>(
    () => new Set(contest.contest_subjects.length === 1 ? [contest.contest_subjects[0].id] : []),
  )
  const left = countdown(contest.exam_date, today)
  const total = contestProgress(contest.contest_subjects)
  const details = [contest.organization, contest.role, contest.board].filter(Boolean).join(' · ')

  const toggle = (subjectId: string) =>
    setOpen((s) => {
      const next = new Set(s)
      if (next.has(subjectId)) next.delete(subjectId)
      else next.add(subjectId)
      return next
    })

  return (
    <section className="flex flex-col gap-5" aria-labelledby="concurso-titulo">
      <div>
        {back}
        <header className="mt-1 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1
              id="concurso-titulo"
              className="font-display text-2xl leading-tight font-semibold md:text-3xl"
            >
              {contest.name}
            </h1>
            {details && <p className="mt-1 text-muted">{details}</p>}
          </div>
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="flex min-h-11 items-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-medium hover:bg-lavender-mist"
          >
            <Pencil size={15} strokeWidth={1.6} aria-hidden="true" />
            Editar concurso
          </button>
        </header>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-[1fr_2fr]">
        <section className={`${card} p-5`} aria-labelledby="contagem">
          <h2 id="contagem" className="text-sm text-muted">
            Contagem regressiva
          </h2>
          {left.kind === 'future' ? (
            <p className="mt-1 text-plum">
              <span className="font-display text-4xl font-semibold">{left.days}</span>{' '}
              {left.days === 1 ? 'dia para a prova' : 'dias para a prova'}
            </p>
          ) : left.kind === 'none' ? (
            <p className="mt-1">
              Sem data da prova.{' '}
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="font-medium text-plum underline-offset-4 hover:underline"
              >
                Adicionar
              </button>
            </p>
          ) : (
            <p className="mt-1 font-medium text-plum">{left.text}</p>
          )}
          {contest.exam_date && left.kind === 'future' && (
            <p className="mt-1 text-sm text-muted">Prova em {shortDate(contest.exam_date)}</p>
          )}
        </section>
        <section
          className={`${card} flex flex-col justify-between gap-3 p-5`}
          aria-labelledby="progresso"
        >
          <h2 id="progresso" className="text-sm text-muted">
            Progresso no edital
          </h2>
          <ProgressBar
            progress={total}
            label={
              total.total === 0
                ? 'Adicione as matérias e os tópicos do edital'
                : `${total.done} de ${total.total} tópicos estudados`
            }
          />
          {contest.notice_url && (
            <a
              href={contest.notice_url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center gap-1.5 self-start text-sm font-medium text-plum underline-offset-4 hover:underline"
            >
              Abrir o edital
              <ExternalLink size={14} strokeWidth={1.8} aria-hidden="true" />
              <span className="sr-only">(abre em outra aba)</span>
            </a>
          )}
        </section>
      </div>

      <section aria-labelledby="materias" className="flex flex-col gap-3">
        <h2 id="materias" className="font-display text-lg font-semibold">
          Matérias do edital
        </h2>
        {contest.contest_subjects.length === 0 && (
          <p className="text-sm text-muted">
            Comece pelas matérias (Português, Informática…). Depois, cole os tópicos de cada uma.
          </p>
        )}
        <ul className="flex flex-col gap-3">
          {contest.contest_subjects.map((s) => (
            <SubjectCard
              key={s.id}
              contestId={contest.id}
              subject={s}
              open={open.has(s.id)}
              onToggle={() => toggle(s.id)}
              today={today}
            />
          ))}
        </ul>
        <AddSubjectForm
          contest={contest}
          onCreated={(subjectId) => setOpen((s) => new Set(s).add(subjectId))}
        />
      </section>

      {contest.contest_subjects.length > 0 && <ScheduleSection contest={contest} today={today} />}

      <QuestionsSection contest={contest} today={today} />

      <ReviewsTable contest={contest} today={today} />

      {editing && <ContestForm contest={contest} onClose={() => setEditing(false)} />}
    </section>
  )
}

// ------------------------------------------------------------------- matérias

function SubjectCard({
  contestId,
  subject,
  open,
  onToggle,
  today,
}: {
  contestId: string
  subject: SubjectWithTopics
  open: boolean
  onToggle: () => void
  today: string
}) {
  const panelId = useId()
  const [renaming, setRenaming] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const rename = useRenameSubject()
  const remove = useDeleteSubject()
  const toast = useToast()
  const p = progress(subject.contest_topics)

  return (
    <li className={card}>
      <div className="flex items-center gap-1 p-2 pr-3">
        {renaming ? (
          <InlineEdit
            label="Nome da matéria"
            value={subject.name}
            onCancel={() => setRenaming(false)}
            onSave={async (name) => {
              try {
                await rename.mutateAsync({ id: subject.id, name })
                setRenaming(false)
              } catch (err) {
                toast.show(isDuplicate(err) ? 'Já existe uma matéria com esse nome.' : SAVE_ERROR)
              }
            }}
          />
        ) : (
          <button
            type="button"
            onClick={onToggle}
            aria-expanded={open}
            aria-controls={panelId}
            className="flex min-h-12 min-w-0 flex-1 items-center gap-3 rounded-xl px-3 text-left hover:bg-porcelain"
          >
            <ChevronDown
              size={18}
              strokeWidth={1.6}
              aria-hidden="true"
              className={`shrink-0 text-muted transition-transform ${open ? '' : '-rotate-90'}`}
            />
            <span className="min-w-0 flex-1">
              <span className="block font-medium">{subject.name}</span>
              <span className="text-[12.5px] text-muted">
                {p.total === 0
                  ? 'Sem tópicos'
                  : `${p.done} de ${p.total} estudados · ${p.percent}%`}
              </span>
            </span>
            <span
              aria-hidden="true"
              className="hidden h-1.5 w-24 overflow-hidden rounded-full bg-line-soft sm:block"
            >
              <span className="block h-full bg-orchid" style={{ width: `${p.percent}%` }} />
            </span>
          </button>
        )}
        {!renaming && (
          <>
            <button
              type="button"
              onClick={() => setRenaming(true)}
              aria-label={`Renomear ${subject.name}`}
              className={iconButton}
            >
              <Pencil size={15} strokeWidth={1.6} aria-hidden="true" />
            </button>
            {confirming ? (
              <span className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() =>
                    remove.mutate(subject.id, {
                      onSuccess: () => toast.show(`${subject.name} excluída.`),
                      onError: () => {
                        setConfirming(false)
                        toast.show(SAVE_ERROR)
                      },
                    })
                  }
                  className="min-h-9 rounded-lg bg-plum px-3 text-xs font-medium text-on-accent"
                >
                  Excluir matéria e tópicos
                </button>
                <button
                  type="button"
                  onClick={() => setConfirming(false)}
                  className="min-h-9 rounded-lg px-2 text-xs"
                >
                  Manter
                </button>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => setConfirming(true)}
                aria-label={`Excluir ${subject.name}`}
                className={iconButton}
              >
                <Trash2 size={15} strokeWidth={1.6} aria-hidden="true" />
              </button>
            )}
          </>
        )}
      </div>

      {open && (
        <div id={panelId} className="border-t border-line-soft px-5 pt-2 pb-4">
          {subject.contest_topics.length > 0 && (
            <ul aria-label={`Tópicos de ${subject.name}`}>
              {subject.contest_topics.map((t) => (
                <TopicRow key={t.id} contestId={contestId} topic={t} today={today} />
              ))}
            </ul>
          )}
          <AddTopicsForm subject={subject} />
        </div>
      )}
    </li>
  )
}

function AddSubjectForm({
  contest,
  onCreated,
}: {
  contest: ContestDetail
  onCreated: (id: string) => void
}) {
  const id = useId()
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const create = useCreateSubject()

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const value = name.trim()
    if (!value) {
      setError('Escreva o nome da matéria.')
      return
    }
    setError(null)
    try {
      const subject = await create.mutateAsync({
        contestId: contest.id,
        name: value,
        position: nextPosition(contest.contest_subjects),
      })
      setName('')
      onCreated(subject.id)
    } catch (err) {
      setError(isDuplicate(err) ? 'Já existe uma matéria com esse nome.' : SAVE_ERROR)
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className={`${card} flex flex-col gap-2 p-4`}>
      <label htmlFor={id} className="text-sm text-muted">
        Nova matéria
      </label>
      <div className="flex gap-2">
        <input
          id={id}
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={200}
          placeholder="Ex.: Língua Portuguesa"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className="min-h-11 min-w-0 flex-1 rounded-xl border border-line bg-surface px-3"
        />
        <button
          type="submit"
          disabled={create.isPending}
          className="min-h-11 rounded-xl bg-plum px-4 text-sm font-medium text-on-accent hover:bg-deep-aubergine disabled:opacity-60"
        >
          Adicionar
        </button>
      </div>
      {error && (
        <p id={`${id}-error`} className="text-sm text-plum">
          {error}
        </p>
      )}
    </form>
  )
}

// ------------------------------------------------------------------- tópicos

function TopicRow({
  contestId,
  topic,
  today,
}: {
  contestId: string
  topic: SubjectWithTopics['contest_topics'][number]
  today: string
}) {
  const id = useId()
  const [renaming, setRenaming] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const rename = useRenameTopic()
  const studied = useSetTopicStudied()
  const remove = useDeleteTopic()
  const toast = useToast()
  const planned = plannedFor(topic)

  if (renaming) {
    return (
      <li className="py-1.5">
        <InlineEdit
          label="Nome do tópico"
          value={topic.title}
          onCancel={() => setRenaming(false)}
          onSave={async (title) => {
            try {
              await rename.mutateAsync({ id: topic.id, title })
              setRenaming(false)
            } catch {
              toast.show(SAVE_ERROR)
            }
          }}
        />
      </li>
    )
  }

  return (
    <li className="flex min-h-12 items-center gap-3 border-b border-line-soft last:border-b-0">
      <input
        id={id}
        type="checkbox"
        checked={Boolean(topic.studied_on)}
        onChange={(e) => {
          const checked = e.target.checked
          if (checked) celebrate(e.target)
          studied.mutate(
            { contestId, id: topic.id, studiedOn: checked ? today : null },
            {
              onSuccess: () =>
                toast.show(
                  checked
                    ? 'Estudado! As revisões de 1, 7 e 30 dias já estão na agenda.'
                    : 'Desmarcado. As revisões pendentes saíram da agenda.',
                ),
              onError: () => toast.show(SAVE_ERROR),
            },
          )
        }}
        className="size-5 shrink-0 accent-orchid"
      />
      <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer py-2 text-sm">
        <span className={topic.studied_on ? 'text-muted' : ''}>{topic.title}</span>{' '}
        {topic.studied_on && (
          <span className="block text-xs text-muted">
            estudado em {shortDate(topic.studied_on).slice(0, 5)}
          </span>
        )}
        {planned && (
          <span className="block text-xs text-muted">
            {planned === today
              ? 'planejado para hoje'
              : `planejado para ${shortDate(planned).slice(0, 5)}`}
          </span>
        )}
      </label>
      <button
        type="button"
        onClick={() => setRenaming(true)}
        aria-label={`Renomear ${topic.title}`}
        className={iconButton}
      >
        <Pencil size={14} strokeWidth={1.6} aria-hidden="true" />
      </button>
      {confirming ? (
        <button
          type="button"
          onClick={() =>
            remove.mutate(topic.id, {
              onError: () => {
                setConfirming(false)
                toast.show(SAVE_ERROR)
              },
            })
          }
          onBlur={() => setConfirming(false)}
          autoFocus
          className="min-h-9 rounded-lg bg-plum px-3 text-xs font-medium text-on-accent"
        >
          Confirmar exclusão
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setConfirming(true)}
          aria-label={`Excluir ${topic.title}`}
          className={iconButton}
        >
          <Trash2 size={14} strokeWidth={1.6} aria-hidden="true" />
        </button>
      )}
    </li>
  )
}

function AddTopicsForm({ subject }: { subject: SubjectWithTopics }) {
  const id = useId()
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)
  const create = useCreateTopics()
  const toast = useToast()

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const existing = new Set(subject.contest_topics.map((t) => t.title.toLowerCase()))
    const titles = parseTopicList(text).filter((t) => !existing.has(t.toLowerCase()))
    if (titles.length === 0) {
      setError(text.trim() ? 'Esses tópicos já estão na lista.' : 'Escreva pelo menos um tópico.')
      return
    }
    setError(null)
    try {
      await create.mutateAsync({
        subjectId: subject.id,
        titles,
        position: nextPosition(subject.contest_topics),
      })
      setText('')
      toast.show(
        titles.length === 1 ? '1 tópico adicionado.' : `${titles.length} tópicos adicionados.`,
      )
    } catch {
      setError(SAVE_ERROR)
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="mt-3 flex flex-col gap-2">
      <label htmlFor={id} className="text-sm text-muted">
        Adicionar tópicos
      </label>
      <textarea
        id={id}
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={3}
        maxLength={20000}
        placeholder={'Um por linha. Dá para colar a lista do edital:\n1. Ortografia\n2. Crase'}
        aria-describedby={`${id}-hint${error ? ` ${id}-error` : ''}`}
        aria-invalid={error ? true : undefined}
        className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm"
      />
      <p id={`${id}-hint`} className="sr-only">
        Um tópico por linha. Números e marcadores do edital são removidos.
      </p>
      {error && (
        <p id={`${id}-error`} className="text-sm text-plum">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={create.isPending}
        className="min-h-11 self-end rounded-xl border border-line px-4 text-sm font-medium text-plum hover:bg-lavender-mist disabled:opacity-60"
      >
        {create.isPending ? 'Adicionando…' : 'Adicionar tópicos'}
      </button>
    </form>
  )
}

// ------------------------------------------------------------------- revisões

function ReviewsTable({ contest, today }: { contest: ContestDetail; today: string }) {
  const rows = reviewRows(contest)
  return (
    <section aria-labelledby="revisoes" className={`${card} p-5`}>
      <h2 id="revisoes" className="font-display text-lg font-semibold">
        Revisões
      </h2>
      <p className="mt-0.5 text-sm text-muted">
        Ao marcar um tópico como estudado, as revisões de 1, 7 e 30 dias entram sozinhas na agenda e
        aparecem no Hoje.
      </p>
      {rows.length === 0 ? (
        <p className="mt-4 text-sm text-muted">Nenhum tópico estudado ainda.</p>
      ) : (
        <div className="relative -mx-5 mt-3 overflow-x-auto px-5">
          <table className="w-full min-w-[320px] text-left text-sm">
            <thead>
              <tr className="text-xs text-muted">
                <th scope="col" className="py-2 pr-3 font-normal">
                  Tópico
                </th>
                <th scope="col" className="hidden py-2 pr-3 font-normal sm:table-cell">
                  Estudado
                </th>
                {REVIEW_INTERVALS.map((d) => (
                  <th key={d} scope="col" className="py-2 pr-1 text-center font-normal sm:pr-2">
                    {d === 1 ? '1 dia' : `${d} dias`}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.topic.id} className="border-t border-line-soft">
                  <th scope="row" className="py-2.5 pr-3 font-normal">
                    <span className="block break-words">{row.topic.title}</span>
                    <span className="text-xs text-muted">{row.subject}</span>
                  </th>
                  <td className="hidden py-2.5 pr-3 text-muted tabular-nums sm:table-cell">
                    {row.topic.studied_on ? shortDate(row.topic.studied_on).slice(0, 5) : '–'}
                  </td>
                  {row.reviews.map((r, i) => (
                    <td key={REVIEW_INTERVALS[i]} className="py-2 pr-1 text-center sm:pr-2">
                      {r ? (
                        <ReviewCell topic={row.topic.title} review={r} today={today} />
                      ) : (
                        <span className="text-muted" aria-label="sem revisão">
                          –
                        </span>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

function ReviewCell({
  topic,
  review,
  today,
}: {
  topic: string
  review: ReviewStatus
  today: string
}) {
  const toggle = useToggleReview()
  const toast = useToast()
  const label = `${topic}: revisão de ${review.interval === 1 ? '1 dia' : `${review.interval} dias`}, ${
    review.date === today ? 'hoje' : shortDate(review.date).slice(0, 5)
  }`
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={review.done}
      aria-label={label}
      disabled={toggle.isPending}
      onClick={(e) => {
        if (!review.done) celebrate(e.currentTarget)
        toggle.mutate(
          { itemId: review.itemId, date: review.date, done: !review.done },
          { onError: () => toast.show(SAVE_ERROR) },
        )
      }}
      className={`inline-flex min-h-9 min-w-[58px] items-center justify-center gap-1 rounded-lg border px-2 text-xs tabular-nums sm:min-w-[72px] ${
        review.done
          ? 'border-sage-strong bg-sage text-sage-ink-soft'
          : review.date === today
            ? 'border-orchid bg-lavender-mist font-semibold text-plum'
            : 'border-line bg-surface hover:bg-porcelain'
      }`}
    >
      {review.done && <Check size={13} strokeWidth={2.4} aria-hidden="true" />}
      {review.date === today && !review.done ? 'hoje' : shortDate(review.date).slice(0, 5)}
    </button>
  )
}

// ------------------------------------------------------------------- edição em linha

function InlineEdit({
  label,
  value,
  onSave,
  onCancel,
}: {
  label: string
  value: string
  onSave: (value: string) => void | Promise<void>
  onCancel: () => void
}) {
  const [text, setText] = useState(value)

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    const v = text.trim()
    if (!v || v === value) onCancel()
    else void onSave(v)
  }
  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Escape') {
      e.preventDefault()
      onCancel()
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex min-w-0 flex-1 items-center gap-2 px-1">
      <input
        aria-label={label}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={onKeyDown}
        autoFocus
        maxLength={300}
        className="min-h-10 min-w-0 flex-1 rounded-lg border border-line bg-surface px-3 text-sm"
      />
      <button
        type="submit"
        className="min-h-10 rounded-lg bg-plum px-3 text-xs font-medium text-on-accent"
      >
        Salvar
      </button>
      <button type="button" onClick={onCancel} className="min-h-10 rounded-lg px-2 text-xs">
        Cancelar
      </button>
    </form>
  )
}
