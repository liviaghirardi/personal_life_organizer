import type { Session } from '@supabase/supabase-js'
import { type ReactNode, useEffect, useState } from 'react'
import { forgetPushDevice } from '../features/notifications/push'
import { AuthContext, type AuthState } from './auth'
import { signInProblem } from './signInProblem'
import { readStoredSession } from './storedSession'
import { supabase } from './supabase'

/** Quanto esperar a renovação do acesso antes de abrir com os dados salvos. */
const REFRESH_WAIT_MS = 3000

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)
  const [signInError, setSignInError] = useState<string | null>(null)

  useEffect(() => {
    const settle = (next: Session | null) => {
      setSession(next)
      setLoading(false)
    }
    // Só aqui o Supabase conta que a volta do Google falhou; getSession responde
    // apenas "sem sessão". Com a sessão guardada, o erro no endereço é de outra
    // coisa, como a volta do Google Agenda.
    void supabase.auth.initialize().then(({ error }) => {
      if (error && !readStoredSession()) setSignInError(signInProblem(error))
    })
    // Sem internet, o acesso vencido não se renova e o Supabase responde "sem
    // sessão". Enquanto ela estiver guardada, a pessoa continua dentro.
    supabase.auth.getSession().then(({ data }) => settle(data.session ?? readStoredSession()))
    const { data } = supabase.auth.onAuthStateChange((event, next) =>
      settle(next ?? (event === 'SIGNED_OUT' ? null : readStoredSession())),
    )
    const openAnyway = () => {
      const stored = readStoredSession()
      if (!stored) return
      setSession((current) => current ?? stored)
      setLoading(false)
    }
    const timer = setTimeout(openAnyway, navigator.onLine ? REFRESH_WAIT_MS : 0)
    return () => {
      clearTimeout(timer)
      data.subscription.unsubscribe()
    }
  }, [])

  const value: AuthState = {
    loading,
    session,
    user: session?.user ?? null,
    signInError,
    async signInWithGoogle(returnTo = '/') {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: new URL(returnTo, window.location.origin).toString() },
      })
      if (error) throw error
    },
    async signOut() {
      await forgetPushDevice()
      const { error } = await supabase.auth.signOut()
      if (error) throw error
    },
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
