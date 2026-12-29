/** Quando uma tela não abre: o arquivo dela não chegou ou algo quebrou ao mostrar. */
export function ScreenError() {
  return (
    <main className="flex h-full flex-col items-center justify-center px-6 text-center">
      <h1 className="font-display text-xl font-semibold">Não deu para abrir esta tela</h1>
      <p className="mt-2 max-w-sm text-muted">
        Confira sua conexão e tente de novo. O que você já salvou continua guardado.
      </p>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="mt-6 min-h-11 rounded-xl bg-plum px-5 font-medium text-on-accent hover:bg-deep-aubergine"
      >
        Tentar de novo
      </button>
    </main>
  )
}
