import { MutationCache, QueryClient } from '@tanstack/react-query'
import { registerOfflineActions } from './offline/actions'
import { isNetworkError, reportNetworkError } from './offline/connection'
import { KEEP_MS } from './offline/storage'

/** O que o PIN protege sai da memória logo depois de fechar a tela. */
const PRIVATE_GC_MS = 5 * 60_000

export function createQueryClient() {
  const qc = new QueryClient({
    mutationCache: new MutationCache({
      onError: (error) => {
        if (isNetworkError(error)) reportNetworkError()
      },
    }),
    defaultOptions: {
      queries: {
        // Os dados são da própria usuária e mudam pouco fora do app.
        staleTime: 30_000,
        // O que sai da memória também sai da cópia para uso sem internet.
        gcTime: KEEP_MS,
        // Sem conexão, espera ela voltar com os últimos dados na tela.
        retry: (count, error) => {
          if (!isNetworkError(error)) return count < 1
          reportNetworkError()
          return true
        },
      },
      // Fora as ações offline, salvar sem internet falha na hora, com aviso,
      // em vez de ficar "Salvando…" até a conexão voltar.
      mutations: { retry: 0, networkMode: 'always' },
    },
  })
  for (const key of ['finance', 'doctors', 'diary'])
    qc.setQueryDefaults([key], { gcTime: PRIVATE_GC_MS })
  registerOfflineActions(qc)
  return qc
}
