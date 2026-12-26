import { onlineManager, type QueryClient, type QueryKey } from '@tanstack/react-query'

/**
 * Sem internet, um período novo (o dia seguinte, a semana que virou) ainda não
 * foi buscado. Monta a lista dele com o que as outras consultas do mesmo tipo
 * já trouxeram, para a tela abrir em vez de ficar carregando. Nasce
 * desatualizada, então recarrega assim que a conexão volta.
 */
export function offlineSeed<T>(
  qc: QueryClient,
  prefix: QueryKey,
  belongs: (row: T) => boolean,
  identity: (row: T) => string,
) {
  return {
    initialDataUpdatedAt: 0,
    initialData: (): T[] | undefined => {
      if (onlineManager.isOnline()) return undefined
      const lists = qc
        .getQueriesData<T[]>({ queryKey: prefix })
        .flatMap(([, data]) => (Array.isArray(data) ? [data] : []))
      if (lists.length === 0) return undefined
      const rows = new Map<string, T>()
      for (const row of lists.flat()) if (belongs(row)) rows.set(identity(row), row)
      return [...rows.values()]
    },
  }
}
