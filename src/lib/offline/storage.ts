import {
  dehydrate,
  type DehydratedState,
  hydrate,
  type Query,
  type QueryClient,
} from '@tanstack/react-query'
import { createStore, del, get, keys, set } from 'idb-keyval'
import { isUnsent } from './actions'

/** Aumente quando o formato dos dados guardados mudar de um jeito incompatível. */
const VERSION = 1
/** Depois de tanto tempo sem abrir o app, os dados guardados não valem mais. */
export const KEEP_MS = 14 * 24 * 3_600_000

type Saved = { version: number; savedAt: number; state: DehydratedState }

/**
 * Consultas que nunca são guardadas no aparelho: o que o PIN protege, para a
 * cópia não ser um atalho por fora dele, e o que não serve sem internet.
 */
const NEVER_SAVED = new Set(['finance', 'doctors', 'diary', 'profile-photo'])

function isSaved({ queryKey, state }: Query): boolean {
  if (state.status !== 'success' || NEVER_SAVED.has(String(queryKey[0]))) return false
  return !(queryKey[0] === 'notebook' && queryKey[1] === 'search')
}

const store = (() => {
  let opened: ReturnType<typeof createStore> | undefined
  return () => (opened ??= createStore('lune-offline', 'copias'))
})()

export async function saveCopy(userId: string, qc: QueryClient): Promise<void> {
  const state = dehydrate(qc, {
    shouldDehydrateQuery: isSaved,
    shouldDehydrateMutation: isUnsent,
    shouldRedactErrors: () => true,
  })
  const saved: Saved = {
    version: VERSION,
    savedAt: Date.now(),
    state: {
      queries: state.queries.map((q) => ({
        ...q,
        state: { ...q.state, error: null, fetchFailureReason: null, fetchMeta: null },
      })),
      mutations: state.mutations.map(({ mutationKey, scope, state: s }) => ({
        mutationKey,
        scope,
        // O estado para desfazer é grande e já não valeria ao reabrir o app.
        state: { ...s, context: undefined, error: null, failureReason: null, isPaused: true },
      })),
    },
  }
  await set(userId, saved, store())
}

/** Lê a cópia da pessoa; quem chama decide se ainda é hora de usá-la. */
export async function readCopy(userId: string): Promise<DehydratedState | null> {
  const saved = await get<Saved>(userId, store())
  if (!saved) return null
  const usable = saved.version === VERSION && Date.now() - saved.savedAt < KEEP_MS
  return {
    // Marcados como desatualizados: com internet, recarregam ao abrir.
    queries: usable
      ? saved.state.queries.map((q) => ({ ...q, state: { ...q.state, isInvalidated: true } }))
      : [],
    // O que a pessoa fez e não foi enviado nunca é descartado por idade.
    mutations: saved.state.mutations,
  }
}

export function applyCopy(qc: QueryClient, state: DehydratedState) {
  hydrate(qc, state)
}

/**
 * Apaga as cópias de quem não está mais usando o app neste aparelho. Só ficam
 * as ações ainda não enviadas, que seguem quando a pessoa entrar de novo.
 */
export async function forgetOthers(currentId: string | null): Promise<void> {
  for (const key of await keys<string>(store())) {
    if (key === currentId) continue
    const saved = await get<Saved>(key, store())
    if (saved?.state.mutations.length)
      await set(
        key,
        { ...saved, state: { queries: [], mutations: saved.state.mutations } },
        store(),
      )
    else await del(key, store())
  }
}
