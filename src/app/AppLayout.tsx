import { Inbox, LogOut, PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import { useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { Avatar } from '../ui/Avatar'
import { Logo } from '../ui/Logo'
import { ToastProvider } from '../ui/Toast'
import { useToast } from '../ui/useToast'
import { useInbox } from '../features/inbox/hooks'
import { QuickCapture } from '../features/inbox/QuickCapture'
import { ItemEditorProvider } from '../features/items/ItemEditorProvider'
import { PushSync } from '../features/notifications/PushSync'
import { useAutoLock } from '../features/pin/hooks'
import { useMe } from '../features/settings/hooks'
import { ThemeSync } from '../features/settings/ThemeSync'
import { useAuth } from '../lib/auth'
import { ConnectionBanner } from './ConnectionBanner'
import {
  type AppModule,
  bottomNavPaths,
  habitsModule,
  inboxModule,
  modules,
  moreIcon as MoreIcon,
  reviewModule,
  settingsModule,
  shoppingModule,
} from './modules'
import { useFocusOnNavigation, usePageTitle } from './navigation'

const SIDEBAR_KEY = 'lune:sidebar-collapsed'

export function AppLayout() {
  return (
    <ToastProvider>
      <ThemeSync />
      <PushSync />
      <ItemEditorProvider>
        <Shell />
      </ItemEditorProvider>
    </ToastProvider>
  )
}

/** Número de capturas esperando organização (0 enquanto carrega). */
function useInboxCount() {
  return useInbox().data?.length ?? 0
}

function InboxBadge({ count, className = '' }: { count: number; className?: string }) {
  if (count === 0) return null
  return (
    <span
      className={`flex h-5 min-w-5 items-center justify-center rounded-full bg-plum px-1.5 text-[11px] leading-none font-semibold text-on-accent ${className}`}
    >
      {count > 99 ? '99+' : count}
    </span>
  )
}

function inboxLabel(count: number) {
  return count === 0
    ? 'Caixa de entrada'
    : `Caixa de entrada, ${count} ${count === 1 ? 'captura' : 'capturas'} para organizar`
}

function Shell() {
  const inboxCount = useInboxCount()
  const mainRef = useRef<HTMLElement>(null)
  const title = usePageTitle()
  useAutoLock()
  useFocusOnNavigation(mainRef)
  return (
    <div className="flex h-full">
      <a
        href="#conteudo"
        onClick={(e) => {
          e.preventDefault()
          mainRef.current?.focus()
        }}
        className="sr-only z-50 rounded-xl bg-plum px-4 py-3 font-medium text-on-accent focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Pular para o conteúdo
      </a>
      <Sidebar inboxCount={inboxCount} />
      <main
        ref={mainRef}
        id="conteudo"
        tabIndex={-1}
        aria-label={title}
        className="min-w-0 flex-1 overflow-y-auto pt-safe pb-[calc(76px+env(safe-area-inset-bottom)+72px)] outline-none md:pb-24"
      >
        <ConnectionBanner />
        <header className="flex items-center justify-between px-5 pt-5 md:hidden">
          <Logo />
          <div className="flex items-center gap-2">
            <Link
              to="/caixa-de-entrada"
              aria-label={inboxLabel(inboxCount)}
              className="relative rounded-lg p-2 text-muted hover:bg-lavender-mist hover:text-plum"
            >
              <Inbox size={22} strokeWidth={1.6} aria-hidden="true" />
              <InboxBadge count={inboxCount} className="absolute -top-0.5 -right-0.5" />
            </Link>
            <Link to="/configuracoes" aria-label="Configurações e perfil">
              <UserAvatar />
            </Link>
          </div>
        </header>
        <div className="mx-auto w-full max-w-6xl px-5 py-6 md:px-10 md:py-10">
          <Outlet />
        </div>
      </main>
      <BottomNav />
      <QuickCapture />
    </div>
  )
}

function Sidebar({ inboxCount }: { inboxCount: number }) {
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(SIDEBAR_KEY) === '1')

  function toggle() {
    setCollapsed((c) => {
      localStorage.setItem(SIDEBAR_KEY, c ? '0' : '1')
      return !c
    })
  }

  const ToggleIcon = collapsed ? PanelLeftOpen : PanelLeftClose

  return (
    <aside
      className={`hidden shrink-0 flex-col border-r border-line bg-surface transition-[width] duration-200 md:flex ${
        collapsed ? 'w-[72px]' : 'w-64'
      }`}
    >
      <div
        className={`flex h-16 items-center ${collapsed ? 'justify-center' : 'justify-between px-5'}`}
      >
        {!collapsed && <Logo />}
        <button
          type="button"
          onClick={toggle}
          className="rounded-lg p-2 text-muted hover:bg-lavender-mist hover:text-plum"
          aria-label={collapsed ? 'Abrir menu' : 'Recolher menu'}
          aria-expanded={!collapsed}
        >
          <ToggleIcon size={20} strokeWidth={1.6} />
        </button>
      </div>

      <nav aria-label="Módulos" className="flex flex-1 flex-col gap-1 px-3 py-2">
        {modules.map((m) => (
          <SidebarLink key={m.path} module={m} collapsed={collapsed} />
        ))}
        <div className="mt-2 border-t border-line-soft pt-2">
          <SidebarLink
            module={inboxModule}
            collapsed={collapsed}
            badge={inboxCount}
            ariaLabel={inboxLabel(inboxCount)}
          />
          <SidebarLink module={habitsModule} collapsed={collapsed} />
          <SidebarLink module={reviewModule} collapsed={collapsed} />
          <SidebarLink module={shoppingModule} collapsed={collapsed} />
        </div>
        <div className="mt-auto border-t border-line-soft pt-2">
          <SidebarLink module={settingsModule} collapsed={collapsed} />
          <UserRow collapsed={collapsed} />
        </div>
      </nav>
    </aside>
  )
}

function UserAvatar({ size }: { size?: number }) {
  const { name, photo } = useMe()
  return <Avatar name={name} src={photo} size={size} />
}

function UserRow({ collapsed }: { collapsed: boolean }) {
  const { user, signOut } = useAuth()
  const { name } = useMe()
  const toast = useToast()

  async function leave() {
    try {
      await signOut()
    } catch {
      toast.show('Não deu para sair agora. Confira sua conexão e tente de novo.')
    }
  }

  return (
    <div
      className={`mt-2 flex min-h-12 items-center gap-3 ${collapsed ? 'flex-col py-2' : 'px-3'}`}
    >
      <UserAvatar size={30} />
      {!collapsed && (
        <span className="min-w-0 flex-1 truncate text-[14px]" title={user?.email}>
          {name ?? user?.email}
        </span>
      )}
      <button
        type="button"
        onClick={() => void leave()}
        className="rounded-lg p-2 text-muted hover:bg-lavender-mist hover:text-plum"
        aria-label="Sair"
        title="Sair"
      >
        <LogOut size={18} strokeWidth={1.6} />
      </button>
    </div>
  )
}

function SidebarLink({
  module: { path, label, icon: Icon },
  collapsed,
  badge = 0,
  ariaLabel,
}: {
  module: AppModule
  collapsed: boolean
  badge?: number
  ariaLabel?: string
}) {
  return (
    <NavLink
      to={path}
      end={path === '/'}
      title={collapsed ? label : undefined}
      aria-label={ariaLabel}
      className={({ isActive }) =>
        `relative flex min-h-11 items-center gap-3 rounded-xl px-3 text-[14.5px] transition-colors ${
          collapsed ? 'justify-center' : ''
        } ${
          isActive
            ? 'bg-lavender-mist font-semibold text-plum'
            : 'text-muted hover:bg-porcelain hover:text-deep-aubergine'
        }`
      }
    >
      <Icon size={20} strokeWidth={1.6} aria-hidden="true" className="shrink-0" />
      <span className={collapsed ? 'sr-only' : 'flex-1'}>{label}</span>{' '}
      <InboxBadge count={badge} className={collapsed ? 'absolute top-0.5 right-1' : ''} />
    </NavLink>
  )
}

function BottomNav() {
  const { pathname } = useLocation()
  const tabs = modules.filter((m) => bottomNavPaths.includes(m.path))
  const inMore = !tabs.some((t) =>
    t.path === '/' ? pathname === '/' : pathname.startsWith(t.path),
  )

  const itemClass = (active: boolean) =>
    `flex flex-col items-center justify-center gap-1 text-[11px] ${
      active ? 'font-semibold text-plum' : 'font-medium text-muted'
    }`

  return (
    <nav
      aria-label="Navegação"
      className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-surface pb-safe md:hidden"
    >
      <div className="grid h-[76px] grid-cols-5 px-1.5 pt-2 pb-3.5">
        {tabs.map(({ path, label, shortLabel, icon: Icon }) => (
          <NavLink
            key={path}
            to={path}
            end={path === '/'}
            className={({ isActive }) => itemClass(isActive)}
          >
            <Icon size={22} strokeWidth={1.6} aria-hidden="true" />
            {shortLabel ?? label}
          </NavLink>
        ))}
        <Link to="/mais" className={itemClass(inMore)} aria-current={inMore ? 'page' : undefined}>
          <MoreIcon size={22} strokeWidth={1.6} aria-hidden="true" />
          Mais
        </Link>
      </div>
    </nav>
  )
}
