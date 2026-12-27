import { Bell } from 'lucide-react'
import { usePushState } from './push'
import { useEnablePush } from './useEnablePush'

/**
 * Convite para ligar as notificações no momento em que elas fazem sentido:
 * quando a pessoa acabou de escolher um lembrete.
 */
export function ReminderPushHint() {
  const state = usePushState()
  const { enable, busy } = useEnablePush()
  if (state !== 'off') return null
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-lilac-wash px-3 py-1.5 text-sm">
      <p className="flex items-center gap-2">
        <Bell size={15} strokeWidth={1.8} aria-hidden="true" className="shrink-0 text-plum" />
        Quer receber este lembrete neste aparelho?
      </p>
      <button
        type="button"
        onClick={() => void enable()}
        disabled={busy}
        className="min-h-11 rounded-xl px-3 font-medium text-plum hover:bg-lavender-mist disabled:opacity-60"
      >
        {busy ? 'Ligando…' : 'Ligar notificações'}
      </button>
    </div>
  )
}
