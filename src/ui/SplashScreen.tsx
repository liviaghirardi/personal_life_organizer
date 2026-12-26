import { Logo } from './Logo'

export function SplashScreen() {
  return (
    <div className="flex h-full items-center justify-center" role="status" aria-label="Carregando">
      <Logo className="animate-pulse" />
    </div>
  )
}
