import { createClient } from '@supabase/supabase-js'
import type { Database } from './database.types'
import { watchedFetch } from './offline/connection'
import { SESSION_KEY } from './storedSession'

const url = import.meta.env.VITE_SUPABASE_URL
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

if (!url || !publishableKey) {
  throw new Error(
    'Faltam VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY. Copie .env.example para .env.local e preencha.',
  )
}

/** Cliente único do Supabase para o app (chave publicável; o acesso aos dados é protegido por RLS). */
export const supabase = createClient<Database>(url, publishableKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    storageKey: SESSION_KEY,
  },
  global: { fetch: watchedFetch },
})
