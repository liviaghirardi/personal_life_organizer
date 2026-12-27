import { useId, useState } from 'react'
import { Dialog } from '../../ui/Dialog'
import { useToast } from '../../ui/useToast'
import type { GoogleStatus } from './api'
import { errorText, useDisconnect, useGoogleStatus, useStartConnection } from './hooks'

const time = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
})

function statusText(status: GoogleStatus): string {
  if (status.needs_reconnect)
    return 'O Google deixou de aceitar o acesso. Conecte de novo para voltar a enviar.'
  if (status.pending) return 'Conectado. Enviando as últimas mudanças, em poucos minutos chegam lá.'
  return status.synced_at
    ? `Conectado. Último envio em ${time.format(new Date(status.synced_at))}.`
    : 'Conectado.'
}

/** Envia os eventos para uma agenda própria no Google. */
export function GoogleCalendarCard() {
  const id = useId()
  const toast = useToast()
  const status = useGoogleStatus()
  const start = useStartConnection()
  const disconnect = useDisconnect()
  const [confirming, setConfirming] = useState(false)
  const data = status.data
  // Depois do clique, a página do Google leva um instante para abrir.
  const opening = start.isPending || start.isSuccess

  function onDisconnect() {
    disconnect.mutate(undefined, {
      onSuccess: ({ calendarDeleted }) => {
        setConfirming(false)
        toast.show(
          calendarDeleted
            ? 'Google Agenda desligado.'
            : 'Desligado. A agenda LUNÉ ficou no Google: apague por lá, se quiser.',
        )
      },
      onError: (error) => toast.show(errorText(error)),
    })
  }

  return (
    <section
      className="rounded-card border border-line bg-surface p-5"
      aria-labelledby={`${id}-title`}
    >
      <h2 id={`${id}-title`} className="font-display text-base font-semibold">
        Google Agenda
      </h2>
      <p className="mt-1 text-sm text-muted">
        Seus eventos aparecem numa agenda chamada LUNÉ, dentro do Google Agenda. Vão só o nome, o
        dia, o horário e a repetição, inclusive das consultas. O LUNÉ não vê suas outras agendas, e
        o que você mudar no Google não volta para cá.
      </p>
      {status.isError && !data ? (
        <button
          type="button"
          onClick={() => void status.refetch()}
          className="mt-2 min-h-11 text-sm text-plum underline-offset-4 hover:underline"
        >
          Não deu para conferir a conexão. Tentar de novo
        </button>
      ) : (
        <>
          <p className="mt-3 text-sm" role="status">
            {!data ? 'Conferindo a conexão…' : data.connected && statusText(data)}
          </p>
          {data && (
            <div className="mt-3 flex flex-wrap gap-2">
              {(!data.connected || data.needs_reconnect) && (
                <button
                  type="button"
                  onClick={() =>
                    start.mutate(undefined, { onError: (e) => toast.show(errorText(e)) })
                  }
                  disabled={opening}
                  className="min-h-11 rounded-xl bg-plum px-5 text-sm font-medium text-on-accent hover:bg-deep-aubergine disabled:opacity-60"
                >
                  {opening
                    ? 'Abrindo o Google…'
                    : data.needs_reconnect
                      ? 'Conectar de novo'
                      : 'Conectar o Google Agenda'}
                </button>
              )}
              {data.connected && (
                <button
                  type="button"
                  onClick={() => setConfirming(true)}
                  className="min-h-11 rounded-xl border border-line px-4 text-sm hover:border-soft-lilac"
                >
                  Desligar
                </button>
              )}
            </div>
          )}
        </>
      )}
      {confirming && (
        <Dialog title="Desligar o Google Agenda" onClose={() => setConfirming(false)}>
          <p>
            A agenda LUNÉ sai do seu Google Agenda, com as cópias dos eventos. Aqui no LUNÉ tudo
            continua igual.
          </p>
          <div className="mt-5 flex justify-end gap-2">
            <button
              type="button"
              data-autofocus
              onClick={() => setConfirming(false)}
              className="min-h-11 rounded-xl px-4 text-sm"
            >
              Manter
            </button>
            <button
              type="button"
              onClick={onDisconnect}
              disabled={disconnect.isPending}
              className="min-h-11 rounded-xl bg-plum px-5 text-sm font-medium text-on-accent hover:bg-deep-aubergine disabled:opacity-60"
            >
              {disconnect.isPending ? 'Desligando…' : 'Desligar'}
            </button>
          </div>
        </Dialog>
      )}
    </section>
  )
}
