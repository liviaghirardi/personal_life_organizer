import type { Session, User } from '@supabase/supabase-js'
import { createContext, useContext } from 'react'

export type AuthState = {
  /** true enquanto a sessão salva ainda está sendo lida. */
  loading: boolean
  session: Session | null
  user: User | null
  /** Motivo, quando o login voltou do Google sem dar certo. */
  signInError: string | null
  signInWithGoogle: (returnTo?: string) => Promise<void>
  signOut: () => Promise<void>
}

export const AuthContext = createContext<AuthState | null>(null)

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth precisa estar dentro de <AuthProvider>')
  return ctx
}

/** Primeiro nome para as saudações, vindo da conta Google. */
export function firstName(user: User | null): string | null {
  const full = (user?.user_metadata?.full_name ?? user?.user_metadata?.name) as string | undefined
  return full?.trim().split(/\s+/)[0] || null
}
