/** Feitos, total e a porcentagem já calculada. */
export type Progress = { done: number; total: number; percent: number }

/** Barra de progresso com o texto ao lado; acessível como progressbar. */
export function ProgressBar({
  progress,
  label,
  size = 'md',
}: {
  progress: Progress
  label: string
  size?: 'sm' | 'md'
}) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 text-[12.5px] text-muted">
        <span>{label}</span>
        {progress.total > 0 && <span className="tabular-nums">{progress.percent}%</span>}
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progress.percent}
        className={`mt-1.5 overflow-hidden rounded-full bg-line-soft ${size === 'sm' ? 'h-1.5' : 'h-2'}`}
      >
        <div
          className="h-full rounded-full bg-orchid transition-[width] duration-200"
          style={{ width: `${progress.percent}%` }}
        />
      </div>
    </div>
  )
}
