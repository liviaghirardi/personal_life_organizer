import { useId } from 'react'
import { Button } from '../../ui/Button'
import { useToast } from '../../ui/useToast'
import { useGrants, useRevoke } from './api'

const day = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long' })

/** Aplicativos que usam o LUNÉ em nome da pessoa. Só aparece se houver algum. */
export function ConnectedAppsCard() {
  const id = useId()
  const toast = useToast()
  const grants = useGrants()
  const revoke = useRevoke()
  if (!grants.data?.length) return null

  return (
    <section
      className="rounded-card border border-line bg-surface p-5"
      aria-labelledby={`${id}-title`}
    >
      <h2 id={`${id}-title`} className="font-display text-base font-semibold">
        Aplicativos conectados
      </h2>
      <p className="mt-1 text-sm text-muted">
        Veem e organizam sua agenda, a caixa de entrada e os concursos.
      </p>
      <ul className="mt-3 flex flex-col gap-2">
        {grants.data.map(({ client, granted_at }) => (
          <li key={client.id} className="flex flex-wrap items-center justify-between gap-3">
            <span className="min-w-0">
              <span className="block font-medium">{client.name}</span>
              <span className="block text-sm text-muted">
                Desde {day.format(new Date(granted_at))}
              </span>
            </span>
            <Button
              aria-label={`Desconectar ${client.name}`}
              disabled={revoke.isPending}
              onClick={() =>
                revoke.mutate(client.id, {
                  onSuccess: () => toast.show(`${client.name} não tem mais acesso.`),
                  onError: () => toast.show('Não deu para desconectar agora. Tente de novo.'),
                })
              }
              variant="secondary"
            >
              Desconectar
            </Button>
          </li>
        ))}
      </ul>
    </section>
  )
}
