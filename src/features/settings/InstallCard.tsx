import { Download } from 'lucide-react'
import { type InstallState, promptInstall, useInstallState } from '../../lib/install'

const TEXT: Record<InstallState, string> = {
  installed: 'O LUNÉ já está instalado neste aparelho.',
  ready: 'Abre em tela cheia, com ícone próprio, e mostra seus últimos dados mesmo sem internet.',
  ios: 'No Safari, toque em Compartilhar e depois em Adicionar à Tela de Início.',
  manual: 'Abra o menu do navegador e procure Instalar app ou Adicionar à tela inicial.',
}

export function InstallCard() {
  const state = useInstallState()
  return (
    <section
      className="rounded-card border border-line bg-surface p-5"
      aria-labelledby="instalar-titulo"
    >
      <h2 id="instalar-titulo" className="font-display text-base font-semibold">
        LUNÉ como app
      </h2>
      <p className="mt-1 text-sm text-muted">{TEXT[state]}</p>
      {state === 'ready' && (
        <button
          type="button"
          onClick={() => void promptInstall()}
          className="mt-4 flex min-h-11 items-center gap-2 rounded-xl bg-plum px-5 text-sm font-medium text-on-accent hover:bg-deep-aubergine"
        >
          <Download size={16} strokeWidth={1.8} aria-hidden="true" />
          Instalar o LUNÉ
        </button>
      )}
    </section>
  )
}
