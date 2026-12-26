import {
  type Mutation,
  type MutateOptions,
  type MutationOptions,
  onlineManager,
  type QueryClient,
  useMutation,
} from '@tanstack/react-query'
import { useCallback } from 'react'
import { readStoredSession } from '../storedSession'
import { supabase } from '../supabase'
import { ConnectionError, isNetworkError, reportNetworkError } from './connection'

/** Prefixo das ações que entram na fila quando não há internet. */
export const OFFLINE_KEY = 'offline'

type Definition<V, R, C> = Pick<
  MutationOptions<R, Error, V, C>,
  'onMutate' | 'onSuccess' | 'onError' | 'onSettled'
> & {
  run: (vars: V) => Promise<R>
  /** Como contar para a pessoa o que não pôde ser salvo. */
  label: (vars: V) => string
  /**
   * false quando repetir muda o resultado (somar água): se a conexão cair no
   * meio do envio, a ação falha em vez de arriscar contar duas vezes.
   */
  repeatable?: boolean
}

type Meta = { label: (vars: unknown) => string; repeatable: boolean }

const registry: MutationOptions<unknown, Error, unknown, unknown>[] = []

/**
 * Uma ação que funciona sem internet: aparece na tela na hora, fica guardada
 * no aparelho e é enviada, na ordem, quando a conexão volta, mesmo que o app
 * tenha sido fechado. Por isso só pode depender das próprias variáveis.
 */
export function offlineAction<V, R, C = unknown>(
  name: string,
  { run, label, repeatable = true, ...callbacks }: Definition<V, R, C>,
): MutationOptions<R, Error, V, C> {
  const options: MutationOptions<R, Error, V, C> = {
    ...callbacks,
    mutationKey: [OFFLINE_KEY, name],
    mutationFn: async (vars) => {
      await ensureSession()
      return run(vars)
    },
    networkMode: 'online',
    // Uma de cada vez, na ordem: criar um item vem antes de concluí-lo.
    scope: { id: OFFLINE_KEY },
    retry: (_count, error) => {
      if (!isNetworkError(error)) return false
      reportNetworkError()
      return repeatable
    },
    retryDelay: 1000,
    meta: { label, repeatable } as Meta,
  }
  registry.push(options as unknown as (typeof registry)[number])
  return options
}

/**
 * Sem o acesso renovado, o pedido iria como visitante e o banco responderia
 * "nada para mudar", como se tivesse dado certo. Melhor esperar.
 */
async function ensureSession() {
  if (!readStoredSession()) return
  const { data } = await supabase.auth.getSession()
  if (!data.session) throw new ConnectionError('Não deu para renovar o acesso.')
}

export const isOfflineAction = (mutation: Mutation) =>
  mutation.options.mutationKey?.[0] === OFFLINE_KEY

/** Ainda por enviar e segura para guardar e enviar depois. */
export function isUnsent(mutation: Mutation): boolean {
  if (!isOfflineAction(mutation) || mutation.state.status !== 'pending') return false
  return mutation.state.isPaused || (mutation.meta as Meta | undefined)?.repeatable !== false
}

type FailureListener = (label: string) => void
const failureListeners = new Set<FailureListener>()

/** Avisa quando uma ação feita sem internet é recusada na hora de enviar. */
export function onSyncFailure(listener: FailureListener) {
  failureListeners.add(listener)
  return () => {
    failureListeners.delete(listener)
  }
}

/** Ensina o cliente a refazer as ações guardadas (as funções não são salvas). */
export function registerOfflineActions(qc: QueryClient) {
  for (const options of registry) qc.setMutationDefaults(options.mutationKey!, options)

  const queued = new WeakSet<Mutation>()
  qc.getMutationCache().subscribe((event) => {
    const { mutation } = event
    if (!mutation || !isOfflineAction(mutation)) return
    if (event.type === 'added' && mutation.state.status === 'pending') queued.add(mutation)
    if (event.type !== 'updated') return
    if (mutation.state.isPaused && !onlineManager.isOnline()) queued.add(mutation)
    if (event.action.type === 'error' && queued.has(mutation)) {
      const label = (mutation.meta as Meta | undefined)?.label(mutation.state.variables)
      failureListeners.forEach((listener) => listener(label ?? 'uma mudança'))
    }
  })
}

/** Resolve quando a conexão cair. */
function connectionLost() {
  let stop = () => {}
  const promise = new Promise<undefined>((resolve) => {
    stop = onlineManager.subscribe((online) => {
      if (!online) resolve(undefined)
    })
  })
  return { promise, stop }
}

/**
 * Usa uma ação offline num componente. `mutateAsync` espera o banco confirmar
 * ou, sem internet, a ação entrar na fila (e aí devolve undefined). Assim os
 * formulários fecham normalmente nos dois casos.
 */
export function useOfflineAction<V, R, C>(options: MutationOptions<R, Error, V, C>) {
  const mutation = useMutation(options)
  const send = mutation.mutateAsync
  const mutateAsync = useCallback(
    async (vars: V, callbacks?: MutateOptions<R, Error, V, C>): Promise<R | undefined> => {
      const sent = send(vars, callbacks)
      // Se falhar depois de entrar na fila, quem avisa é onSyncFailure.
      sent.catch(() => {})
      if (!onlineManager.isOnline()) return undefined
      const lost = connectionLost()
      try {
        return await Promise.race([sent, lost.promise])
      } finally {
        lost.stop()
      }
    },
    [send],
  )
  return { ...mutation, mutateAsync, isPending: mutation.isPending && !mutation.isPaused }
}

/** Id criado no aparelho: reenviar a mesma criação não duplica nada. */
export function newId(): string {
  return crypto.randomUUID()
}

type InsertResult<T> = { data: T | null; error: { code?: string } | null }

/**
 * Confirma uma criação que talvez já tenha chegado ao banco numa tentativa
 * anterior, cuja resposta se perdeu: se o id já existe, vale o que está lá.
 */
export async function insertOnce<T>(
  insert: PromiseLike<InsertResult<T>>,
  existing: (() => PromiseLike<InsertResult<T>>) | null,
): Promise<T> {
  let result = await insert
  if (result.error?.code === '23505' && existing) result = await existing()
  if (result.error) throw result.error
  return result.data as T
}
