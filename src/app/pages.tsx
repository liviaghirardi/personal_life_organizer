import { ChevronRight, LogOut } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { firstName, useAuth } from '../lib/auth'
import { Logo } from '../ui/Logo'
import { bottomNavPaths, inboxModule, modules, settingsModule } from './modules'

/** Página provisória de cada módulo até a feature ser construída. */
export function ModulePlaceholder({ title }: { title: string }) {
  return (
    <section>
      <h1 className="font-display text-2xl font-semibold md:text-3xl">{title}</h1>
      <div className="mt-6 rounded-card border border-line bg-white p-6 text-muted">
        Este cantinho ainda está sendo preparado. Logo, logo ele chega.
      </div>
    </section>
  )
}

/** Visão geral: por enquanto só a saudação; o dashboard vem na #26. */
export function HomePage() {
  const { user } = useAuth()
  const name = firstName(user)
  const [today] = useState(() =>
    new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }).format(
      new Date(),
    ),
  )

  return (
    <section>
      <p className="text-sm text-muted first-letter:uppercase">{today}</p>
      <h1 className="mt-1 font-display text-2xl leading-tight font-semibold md:text-3xl">
        Vamos organizar seu dia
        {name && (
          <>
            , <span className="shadow-[inset_0_-7px_0_var(--color-rose-dust)]">{name}</span>
          </>
        )}
        ?
      </h1>
      <div className="mt-6 rounded-card border border-line bg-white p-6 text-muted">
        Seu painel do dia está sendo preparado. Logo, logo ele chega.
      </div>
    </section>
  )
}

/** Lista dos módulos que não cabem na navegação inferior do celular. */
export function MorePage() {
  const { signOut } = useAuth()
  const items = [
    inboxModule,
    ...modules.filter((m) => !bottomNavPaths.includes(m.path)),
    settingsModule,
  ]
  return (
    <section>
      <h1 className="font-display text-2xl font-semibold">Mais</h1>
      <ul className="mt-6 overflow-hidden rounded-card border border-line bg-white">
        {items.map(({ path, label, icon: Icon }) => (
          <li key={path} className="border-b border-line-soft last:border-b-0">
            <Link to={path} className="flex min-h-14 items-center gap-3 px-4 hover:bg-porcelain">
              <Icon size={20} strokeWidth={1.6} aria-hidden="true" className="text-orchid" />
              <span className="flex-1">{label}</span>
              <ChevronRight size={18} strokeWidth={1.6} aria-hidden="true" className="text-muted" />
            </Link>
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={() => void signOut()}
        className="mt-4 flex min-h-14 w-full items-center gap-3 rounded-card border border-line bg-white px-4 text-plum hover:bg-porcelain"
      >
        <LogOut size={20} strokeWidth={1.6} aria-hidden="true" />
        Sair
      </button>
    </section>
  )
}

export function NotFoundPage() {
  return (
    <section className="flex flex-col items-center py-16 text-center">
      <Logo compact />
      <h1 className="mt-6 font-display text-2xl font-semibold">Essa página se perdeu no caminho</h1>
      <p className="mt-2 max-w-sm text-muted">
        Tudo bem, acontece. Vamos voltar para o começo e seguir no seu tempo.
      </p>
      <Link
        to="/"
        className="mt-6 inline-flex min-h-11 items-center rounded-xl bg-plum px-5 font-medium text-white hover:bg-deep-aubergine"
      >
        Voltar para a visão geral
      </Link>
    </section>
  )
}
