import { LogOut, PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import { useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { QuickCapture } from '../features/inbox/QuickCapture'
import { firstName, useAuth } from '../lib/auth'
import { Avatar } from '../ui/Avatar'
import { Logo } from '../ui/Logo'
import { bottomNavPaths, modules, moreIcon as MoreIcon, settingsModule } from './modules'

const SIDEBAR_KEY = 'lune:sidebar-collapsed'

export function AppLayout() {
  return (
    <div className="flex h-full">
      <Sidebar />
      <main className="flex-1 overflow-y-auto pt-safe pb-[calc(76px+env(safe-area-inset-bottom))] md:pb-0">
        <header className="flex items-center justify-between px-5 pt-5 md:hidden">
          <Logo />
          <Link to="/configuracoes" aria-label="Configurações e perfil">
            <UserAvatar />
          </Link>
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

function Sidebar() {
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
      className={`hidden shrink-0 flex-col border-r border-line bg-white transition-[width] duration-200 md:flex ${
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
        <div className="mt-auto border-t border-line-soft pt-2">
          <SidebarLink module={settingsModule} collapsed={collapsed} />
          <UserRow collapsed={collapsed} />
        </div>
      </nav>
    </aside>
  )
}

function UserAvatar({ size }: { size?: number }) {
  const { user } = useAuth()
  return <Avatar name={firstName(user)} src={user?.user_metadata?.avatar_url} size={size} />
}

function UserRow({ collapsed }: { collapsed: boolean }) {
  const { user, signOut } = useAuth()
  const name = firstName(user)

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
        onClick={() => void signOut()}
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
}: {
  module: (typeof modules)[number]
  collapsed: boolean
}) {
  return (
    <NavLink
      to={path}
      end={path === '/'}
      title={collapsed ? label : undefined}
      className={({ isActive }) =>
        `flex min-h-11 items-center gap-3 rounded-xl px-3 text-[14.5px] transition-colors ${
          collapsed ? 'justify-center' : ''
        } ${
          isActive
            ? 'bg-lavender-mist font-semibold text-plum'
            : 'text-muted hover:bg-porcelain hover:text-deep-aubergine'
        }`
      }
    >
      <Icon size={20} strokeWidth={1.6} aria-hidden="true" className="shrink-0" />
      <span className={collapsed ? 'sr-only' : ''}>{label}</span>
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
      className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-white pb-safe md:hidden"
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
