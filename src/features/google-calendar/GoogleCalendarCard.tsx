import { useId, useState } from 'react'
import { Dialog } from '../../ui/Dialog'
import { useToast } from '../../ui/useToast'
import type { GoogleStatus } from './api'
import { GoogleCalendarList } from './GoogleCalendarList'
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

/** Envia os eventos para uma agenda própria no Google e mostra aqui as outras agendas. */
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
        dia, o horário e a repetição, inclusive das consultas. Suas outras agendas do Google
        aparecem aqui só para consulta, atualizadas a cada 10 minutos: para mudar algo nelas, use o
        Google.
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
          {data?.connected && !data.can_read && !data.needs_reconnect && (
            <p className="mt-3 text-sm">
              Para ver aqui suas outras agendas, falta permitir a leitura na tela do Google. O envio
              continua funcionando.
            </p>
          )}
          {data?.connected && data.can_read && <GoogleCalendarList status={data} />}
          {data && (
            <div className="mt-3 flex flex-wrap gap-2">
              {(!data.connected || data.needs_reconnect || !data.can_read) && (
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
                      : data.connected
                        ? 'Permitir a leitura'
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
            A agenda LUNÉ sai do seu Google Agenda, com as cópias dos eventos. Aqui no LUNÉ tudo o
            que é seu continua igual; as agendas do Google deixam de aparecer.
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
