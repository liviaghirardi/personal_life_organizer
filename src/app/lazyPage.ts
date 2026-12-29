import type { ComponentType } from 'react'
import { PageLoading } from './PageLoading'

/**
 * Uma tela baixada só quando é aberta. O menu aparece na hora; ao navegar, a
 * tela atual fica até a nova chegar. Depois da primeira visita, o service
 * worker já guardou todas, inclusive para usar sem internet.
 */
export function lazyPage<K extends string>(load: () => Promise<Record<K, ComponentType>>, name: K) {
  return {
    lazy: async () => ({ Component: (await load())[name] }),
    HydrateFallback: PageLoading,
  }
}
