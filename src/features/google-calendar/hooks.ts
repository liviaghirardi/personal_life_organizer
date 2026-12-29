import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'
import type { ISODate } from '../../lib/dates'
import type { GoogleCalendar, GoogleCalendarEvent } from '../../lib/db'
import { offlineSeed } from '../../lib/offline/seed'
import * as api from './api'
import { googleEntries } from './events'

const allKey = ['google-calendar'] as const
const statusKey = ['google-calendar', 'status'] as const
const calendarsKey = ['google-calendar', 'calendars'] as const
const eventsKey = ['google-calendar', 'events'] as const
/** O servidor relê o Google a cada 10 minutos. */
const REFRESH_MS = 5 * 60_000

export function useGoogleStatus() {
  return useQuery({
    queryKey: statusKey,
    queryFn: api.fetchStatus,
    // Enquanto o envio ou a leitura não termina, acompanha.
    refetchInterval: ({ state: { data } }) =>
      data?.connected && !data.needs_reconnect && (data.pending || isFirstRead(data))
        ? 15_000
        : false,
  })
}

const isFirstRead = (status: api.GoogleStatus) => status.can_read && !status.read_at

export function useGoogleCalendars() {
  const status = useQueryClient().getQueryData<api.GoogleStatus>(statusKey)
  return useQuery({
    queryKey: calendarsKey,
    queryFn: api.fetchCalendars,
    refetchInterval: status && isFirstRead(status) ? 15_000 : false,
  })
}

/** Compromissos do Google no período, dia a dia. Vazio enquanto carrega. */
export function useGoogleEntries(from: ISODate, to: ISODate) {
  const qc = useQueryClient()
  const calendars = useQuery({ queryKey: calendarsKey, queryFn: api.fetchCalendars })
  const events = useQuery({
    queryKey: [...eventsKey, from, to],
    queryFn: () => api.fetchEvents(from, to),
    refetchInterval: REFRESH_MS,
    // Sem agendas do Google, não há o que buscar.
    enabled: (calendars.data?.length ?? 0) > 0,
    ...offlineSeed<GoogleCalendarEvent>(
      qc,
      eventsKey,
      (e) => e.starts_on <= to && e.ends_on >= from,
      (e) => `${e.calendar_id} ${e.event_id}`,
    ),
  })
  const entries = useMemo(
    () => googleEntries(events.data ?? [], calendars.data ?? [], from, to),
    [events.data, calendars.data, from, to],
  )
  return { entries, isError: calendars.isError || events.isError }
}

export function useShowCalendar() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, visible }: { id: string; visible: boolean }) =>
      api.showCalendar(id, visible),
    onMutate: ({ id, visible }) => {
      qc.setQueryData<GoogleCalendar[]>(calendarsKey, (list) =>
        list?.map((c) => (c.calendar_id === id ? { ...c, visible } : c)),
      )
    },
    onSettled: () => qc.invalidateQueries({ queryKey: allKey }),
  })
}

export function useStartConnection() {
  return useMutation({ mutationFn: api.startConnection, onSuccess: api.goTo })
}

export function useFinishConnection() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ code, state }: { code: string; state: string }) =>
      api.finishConnection(code, state),
    onSettled: () => qc.invalidateQueries({ queryKey: allKey }),
  })
}

export function useDisconnect() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: api.disconnect,
    onSettled: () => qc.invalidateQueries({ queryKey: allKey }),
  })
}

export function errorText(error: unknown): string {
  switch (error instanceof api.GoogleError ? error.reason : '') {
    case 'configuracao':
      return 'A conexão com o Google ainda não foi configurada no servidor.'
    case 'endereco':
      return 'Para conectar, abra o LUNÉ pelo endereço principal.'
    case 'expirado':
      return 'Esse pedido venceu. Tente conectar de novo.'
    case 'permissao':
      return 'Para conectar, deixe marcada a permissão da agenda na tela do Google.'
    default:
      return 'Não deu para falar com o Google agora. Tente de novo.'
  }
}
