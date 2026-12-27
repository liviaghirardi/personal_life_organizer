import { Star } from 'lucide-react'
import { dayLabel, type EntrySummary, entryTitle, excerpt } from './diary'

export function EntryCard({
  entry,
  today,
  query,
  current,
  onOpen,
}: {
  entry: EntrySummary
  today: string
  query?: string
  current: boolean
  onOpen: () => void
}) {
  const parts = excerpt(entry.content_text, query)
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-current={current ? 'true' : undefined}
      className={`flex w-full flex-col gap-1 rounded-card border px-4 py-3.5 text-left ${
        current
          ? 'border-soft-lilac bg-lilac-wash'
          : 'border-line bg-surface hover:border-soft-lilac'
      }`}
    >
      <span className="flex w-full items-center justify-between text-xs text-muted">
        {dayLabel(entry.entry_date, today)}
        {entry.is_important && (
          <Star
            size={14}
            role="img"
            aria-label="Momento importante"
            className="fill-orchid text-orchid"
          />
        )}
      </span>
      <span className="w-full truncate text-sm font-semibold">{entryTitle(entry.title)}</span>
      {parts.length > 0 && (
        <span className="line-clamp-2 text-sm break-words text-muted">
          {parts.map((part, i) =>
            part.hit ? (
              <mark key={i} className="rounded bg-butter-wash px-0.5 text-deep-aubergine">
                {part.text}
              </mark>
            ) : (
              <span key={i}>{part.text}</span>
            ),
          )}
        </span>
      )}
      {entry.tags.length > 0 && (
        <span className="w-full truncate text-xs text-plum">
          {entry.tags.map((t) => `#${t}`).join(' ')}
        </span>
      )}
    </button>
  )
}
