import { Navigate, Outlet, useLocation } from 'react-router'
import { useAuth } from '../lib/auth'
import { Logo } from '../ui/Logo'

/** Protege as rotas do app: sem sessão, manda para o login e volta depois. */
export function RequireAuth() {
  const { loading, session } = useAuth()
  const location = useLocation()

  if (loading) return <SplashScreen />

  if (!session) {
    const returnTo = location.pathname + location.search
    const search = returnTo === '/' ? '' : `?voltar=${encodeURIComponent(returnTo)}`
    return <Navigate to={`/entrar${search}`} replace />
  }

  return <Outlet />
}

export function SplashScreen() {
  return (
    <div className="flex h-full items-center justify-center" role="status" aria-label="Carregando">
      <Logo className="animate-pulse" />
    </div>
  )
}
