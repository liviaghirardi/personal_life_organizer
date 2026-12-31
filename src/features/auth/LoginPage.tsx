import { useEffect, useState } from 'react'
import { Navigate, useSearchParams } from 'react-router'
import { useAuth } from '../../lib/auth'
import { Logo } from '../../ui/Logo'
import { SplashScreen } from '../../ui/SplashScreen'
import { safeReturnPath } from './returnPath'

export function LoginPage() {
  const { loading, session, signInError, signInWithGoogle } = useAuth()
  const [params] = useSearchParams()
  const returnTo = safeReturnPath(params.get('voltar'))
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    document.title = 'Entrar · LUNÉ'
  }, [])

  if (loading) return <SplashScreen />
  if (session) return <Navigate to={returnTo} replace />

  async function handleClick() {
    setPending(true)
    setError(null)
    try {
      await signInWithGoogle(returnTo)
    } catch {
      setError('Não deu para entrar agora. Confira sua conexão e tente de novo.')
      setPending(false)
    }
  }

  return (
    <main className="flex min-h-full items-center justify-center px-6 pt-safe pb-safe">
      <div className="w-full max-w-sm text-center">
        <Logo size="lg" />
        <p className="mt-3 font-logo text-xl text-muted italic">No seu tempo, do seu jeito.</p>

        <div className="mt-10 rounded-card border border-line bg-surface p-6">
          <h1 className="font-display text-xl font-semibold">Que bom te ver por aqui</h1>
          <p className="mt-2 text-sm text-muted">
            Entre para ver seu dia, seus estudos e tudo o que você está construindo.
          </p>
          <button
            type="button"
            onClick={handleClick}
            disabled={pending}
            className="mt-6 inline-flex min-h-12 w-full items-center justify-center gap-3 rounded-xl border border-line bg-surface px-5 font-medium text-deep-aubergine hover:bg-porcelain disabled:opacity-60"
          >
            <GoogleIcon />
            {pending ? 'Abrindo o Google…' : 'Entrar com Google'}
          </button>
          {error && (
            <p role="alert" className="mt-4 text-sm text-plum">
              {error}
            </p>
          )}
          {signInError && !error && !pending && (
            <p role="alert" className="mt-4 text-sm text-plum">
              O Google respondeu, mas o login não terminou. Tente de novo.
              <span className="mt-1 block text-xs">Motivo: {signInError}</span>
            </p>
          )}
        </div>
      </div>
    </main>
  )
}

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path
        fill="#FFC107"
        d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"
      />
      <path
        fill="#FF3D00"
        d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"
      />
      <path
        fill="#4CAF50"
        d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"
      />
      <path
        fill="#1976D2"
        d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"
      />
    </svg>
  )
}
