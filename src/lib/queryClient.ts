import { QueryClient } from '@tanstack/react-query'

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // Os dados são da própria usuária e mudam pouco fora do app.
        staleTime: 30_000,
        retry: 1,
      },
      mutations: { retry: 0 },
    },
  })
}
