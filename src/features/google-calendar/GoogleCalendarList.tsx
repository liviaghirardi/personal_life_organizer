import { useToast } from '../../ui/useToast'
import type { GoogleStatus } from './api'
import { useGoogleCalendars, useShowCalendar } from './hooks'

/** Quais agendas do Google aparecem no LUNÉ. */
export function GoogleCalendarList({ status }: { status: GoogleStatus }) {
  const calendars = useGoogleCalendars()
  const show = useShowCalendar()
  const toast = useToast()

  if (calendars.isError)
    return (
      <button
        type="button"
        onClick={() => void calendars.refetch()}
        className="mt-2 min-h-11 text-sm text-plum underline-offset-4 hover:underline"
      >
        Não deu para carregar suas agendas. Tentar de novo
      </button>
    )
  if (!calendars.data) return null
  if (calendars.data.length === 0)
    return (
      <p className="mt-3 text-sm text-muted">
        {status.read_at
          ? 'Você não tem outras agendas no Google.'
          : 'Lendo suas agendas. Em poucos minutos elas aparecem aqui.'}
      </p>
    )

  return (
    <fieldset className="mt-4">
      <legend className="text-sm font-medium">Agendas do Google que aparecem aqui</legend>
      <ul className="mt-1">
        {calendars.data.map((c) => (
          <li key={c.calendar_id}>
            <label className="flex min-h-11 items-center gap-3 text-sm">
              <input
                type="checkbox"
                checked={c.visible}
                onChange={(e) =>
                  show.mutate(
                    { id: c.calendar_id, visible: e.target.checked },
                    { onError: () => toast.show('Não deu para salvar agora. Tente de novo.') },
                  )
                }
                className="size-4 shrink-0 accent-plum"
              />
              <CalendarDot color={c.color} />
              <span className="min-w-0 break-words">{c.name}</span>
            </label>
          </li>
        ))}
      </ul>
    </fieldset>
  )
}

/** A cor da agenda no Google. */
export function CalendarDot({ color }: { color: string | null | undefined }) {
  return (
    <span
      aria-hidden="true"
      className="size-2 shrink-0 rounded-full bg-mist-strong"
      style={color ? { backgroundColor: color } : undefined}
    />
  )
}
