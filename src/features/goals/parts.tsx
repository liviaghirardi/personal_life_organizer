import { Link } from 'react-router'
import { todayISO } from '../../lib/dates'
import { celebrate } from '../../ui/celebrate'
import { useToast } from '../../ui/useToast'
import { AREA_LABELS } from '../items/areas'
import { type GoalState, type GoalWithCheckins, isYesNo } from './goals'
import { useUpdateGoal } from './hooks'

const LENGTH = 2 * Math.PI * 19

/** Anel de progresso; vazio com "–" quando ainda não dá para saber. */
export function Ring({ state, label }: { state: GoalState; label: string }) {
  const { percent, reached } = state
  return (
    <svg
      width="46"
      height="46"
      viewBox="0 0 46 46"
      role="img"
      aria-label={`${label}: ${percent === null ? 'progresso indisponível' : `${percent}%`}`}
      className="shrink-0"
    >
      <circle cx="23" cy="23" r="19" fill="none" strokeWidth="4" className="stroke-lilac-wash" />
      {!!percent && (
        <circle
          cx="23"
          cy="23"
          r="19"
          fill="none"
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={`${(LENGTH * percent) / 100} ${LENGTH}`}
          transform="rotate(-90 23 23)"
          className={reached ? 'stroke-sage-strong' : 'stroke-orchid'}
        />
      )}
      <text
        x="23"
        y="27"
        textAnchor="middle"
        fontSize="11"
        aria-hidden="true"
        className="fill-deep-aubergine font-medium"
      >
        {percent === null ? '–' : `${percent}%`}
      </text>
    </svg>
  )
}

/** Marca como alcançada uma meta de sim ou não. */
export function GoalCheckbox({ goal }: { goal: GoalWithCheckins }) {
  const update = useUpdateGoal()
  const toast = useToast()
  return (
    <label className="flex size-11 shrink-0 cursor-pointer items-center justify-center">
      <input
        type="checkbox"
        aria-label={`Alcancei: ${goal.title}`}
        checked={goal.achieved_on !== null}
        disabled={update.isPending}
        onChange={(e) => {
          if (e.target.checked) celebrate(e.target)
          update.mutate(
            { id: goal.id, changes: { achieved_on: e.target.checked ? todayISO() : null } },
            {
              onSuccess: () =>
                goal.achieved_on ?? toast.show('Meta alcançada. Mais uma estrela no seu mural!'),
              onError: () => toast.show('Não deu para salvar agora. Tente de novo.'),
            },
          )
        }}
        className="size-4 accent-plum"
      />
    </label>
  )
}

/** Uma meta na lista: progresso, nome e área. */
export function GoalRow({ goal, state }: { goal: GoalWithCheckins; state: GoalState }) {
  return (
    <li className="flex items-center gap-3 border-b border-line-soft py-2.5 last:border-b-0">
      <Ring state={state} label={goal.title} />
      <div className="min-w-0 flex-1">
        <Link to={`/metas/${goal.id}`} className="font-medium break-words hover:text-plum">
          {goal.title}
        </Link>
        <p className="text-[13px] text-muted">{state.text}</p>
      </div>
      {goal.area !== 'metas' && (
        <span className="hidden rounded-full bg-lavender-mist px-2.5 py-0.5 text-[11px] font-medium sm:inline">
          {AREA_LABELS[goal.area]}
        </span>
      )}
      {isYesNo(goal) && <GoalCheckbox goal={goal} />}
    </li>
  )
}
