import { Button } from '../ui/Button' /** Quando uma tela não abre: o arquivo dela não chegou ou algo quebrou ao mostrar. */
export function ScreenError() {
  return (
    <main className="flex h-full flex-col items-center justify-center px-6 text-center">
      <h1 className="font-display text-xl font-semibold">Não deu para abrir esta tela</h1>
      <p className="mt-2 max-w-sm text-muted">
        Confira sua conexão e tente de novo. O que você já salvou continua guardado.
      </p>
      <Button onClick={() => window.location.reload()} size="lg" className="mt-6">
        Tentar de novo
      </Button>
    </main>
  )
}
