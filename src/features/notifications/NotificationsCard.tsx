import { useId, useState } from 'react'
import type { Profile, ProfileChanges } from '../../lib/db'
import { type InstallState, useInstallState } from '../../lib/install'
import { useToast } from '../../ui/useToast'
import { disablePush, type PushState, usePushState } from './push'
import { useEnablePush } from './useEnablePush'

const NOTIFICATIONS = [
  {
    key: 'notify_reminders',
    label: 'Lembretes dos itens',
    detail: 'No horário que você escolher em cada um. Itens sem horário lembram às 8h.',
  },
  {
    key: 'notify_daily_summary',
    label: 'Resumo do dia',
    detail: 'Às 6h, com o que está marcado. Em dia livre, nada chega.',
  },
] as const

function deviceText(state: PushState, install: InstallState): string {
  if (state === 'on') return 'Ligadas neste aparelho.'
  if (state === 'blocked')
    return 'Bloqueadas neste aparelho. Para receber, libere as notificações do LUNÉ nas configurações do navegador.'
  if (state === 'unsupported')
    return install === 'ios'
      ? 'No iPhone e no iPad, primeiro instale o LUNÉ na Tela de Início e abra por lá.'
      : 'Este navegador não recebe notificações.'
  return 'Desligadas neste aparelho.'
}

export function NotificationsCard({
  profile,
  onChange,
}: {
  profile: Profile
  onChange: (changes: ProfileChanges) => void
}) {
  const id = useId()
  const state = usePushState()
  const install = useInstallState()
  const toast = useToast()
  const { enable, busy: enabling } = useEnablePush()
  const [disabling, setDisabling] = useState(false)

  async function disable() {
    setDisabling(true)
    try {
      await disablePush()
    } catch {
      toast.show('Não deu para desligar agora. Tente de novo.')
    } finally {
      setDisabling(false)
    }
  }

  return (
    <section
      className="rounded-card border border-line bg-surface p-5"
      aria-labelledby={`${id}-title`}
    >
      <h2 id={`${id}-title`} className="font-display text-base font-semibold">
        Notificações
      </h2>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
        <p className="min-w-0 flex-1 basis-60 text-sm text-muted" role="status">
          {state === 'loading' ? 'Conferindo este aparelho…' : deviceText(state, install)}
        </p>
        {state === 'off' && (
          <button
            type="button"
            onClick={() => void enable()}
            disabled={enabling}
            className="min-h-11 rounded-xl bg-plum px-5 text-sm font-medium text-on-accent hover:bg-deep-aubergine disabled:opacity-60"
          >
            {enabling ? 'Ligando…' : 'Ligar neste aparelho'}
          </button>
        )}
        {state === 'on' && (
          <button
            type="button"
            onClick={() => void disable()}
            disabled={disabling}
            className="min-h-11 rounded-xl border border-line px-4 text-sm hover:border-soft-lilac disabled:opacity-60"
          >
            {disabling ? 'Desligando…' : 'Desligar neste aparelho'}
          </button>
        )}
      </div>
      <h3 className="mt-4 text-sm text-muted">O que receber, em todos os aparelhos</h3>
      <ul>
        {NOTIFICATIONS.map((n) => (
          <li key={n.key} className="border-b border-line-soft last:border-b-0">
            <label className="flex min-h-14 cursor-pointer items-center gap-3 py-2">
              <input
                type="checkbox"
                checked={profile[n.key]}
                onChange={(e) => onChange({ [n.key]: e.target.checked })}
                aria-label={n.label}
                aria-describedby={`${id}-${n.key}`}
                className="size-5 accent-plum"
              />
              <span>
                <span className="block text-sm font-medium">{n.label}</span>
                <span id={`${id}-${n.key}`} className="block text-[12.5px] text-muted">
                  {n.detail}
                </span>
              </span>
            </label>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-[12.5px] text-muted">
        O nome do item aparece no aviso, mesmo com a tela bloqueada ou o PIN ligado.
      </p>
    </section>
  )
}
