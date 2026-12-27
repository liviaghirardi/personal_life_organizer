import { ProgressBar } from '../studies/ProgressBar'
import { type BookWithLogs, progressText, readingProgress } from './library'

/** Quanto já leu: em barra quando dá para saber a porcentagem. */
export function ReadingBar({ book }: { book: BookWithLogs }) {
  const progress = readingProgress(book)
  const label = progressText(progress)
  if (progress.percent === null) return <p className="text-sm text-muted">{label}</p>
  return (
    <ProgressBar
      progress={{ done: progress.percent, total: 100, percent: progress.percent }}
      label={label}
    />
  )
}
