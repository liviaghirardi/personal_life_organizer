import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import * as api from './api'

const statusKey = ['google-calendar'] as const

export function useGoogleStatus() {
  return useQuery({
    queryKey: statusKey,
    queryFn: api.fetchStatus,
    // Enquanto o envio não termina, acompanha.
    refetchInterval: ({ state }) =>
      state.data?.connected && state.data.pending && !state.data.needs_reconnect ? 15_000 : false,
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
    onSettled: () => qc.invalidateQueries({ queryKey: statusKey }),
  })
}

export function useDisconnect() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: api.disconnect,
    onSettled: () => qc.invalidateQueries({ queryKey: statusKey }),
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
