import {
  Ellipsis,
  CalendarCheck,
  CalendarDays,
  GraduationCap,
  HeartPulse,
  House,
  Inbox,
  Library,
  Sprout,
  type LucideIcon,
  NotebookPen,
  Settings,
  ShoppingBasket,
  Star,
  Wallet,
  Lightbulb,
} from 'lucide-react'

export type AppModule = {
  path: string
  label: string
  /** Rótulo curto para a navegação inferior no celular. */
  shortLabel?: string
  icon: LucideIcon
}

/** Os 9 módulos do LUNÉ, na ordem do menu. */
export const modules: AppModule[] = [
  { path: '/', label: 'Visão geral', shortLabel: 'Início', icon: House },
  { path: '/agenda', label: 'Agenda e rotina', shortLabel: 'Agenda', icon: CalendarDays },
  { path: '/estudos', label: 'Estudos e carreira', shortLabel: 'Estudos', icon: GraduationCap },
  { path: '/financeiro', label: 'Financeiro', icon: Wallet },
  { path: '/saude', label: 'Saúde e autocuidado', icon: HeartPulse },
  { path: '/projetos', label: 'Projetos pessoais', icon: Lightbulb },
  { path: '/biblioteca', label: 'Biblioteca', icon: Library },
  { path: '/metas', label: 'Metas e objetivos', shortLabel: 'Metas', icon: Star },
  { path: '/diario', label: 'Diário pessoal', icon: NotebookPen },
]

export const settingsModule: AppModule = {
  path: '/configuracoes',
  label: 'Configurações',
  icon: Settings,
}

/** Capturas do botão + esperando organização. */
export const inboxModule: AppModule = {
  path: '/caixa-de-entrada',
  label: 'Caixa de entrada',
  icon: Inbox,
}

/** Hábitos com sequência e grade da semana. */
export const habitsModule: AppModule = {
  path: '/habitos',
  label: 'Hábitos',
  icon: Sprout,
}

/** Revisão da semana: números, pendentes e planejamento. */
export const reviewModule: AppModule = {
  path: '/revisao',
  label: 'Revisão semanal',
  icon: CalendarCheck,
}

/** Lista de compras com itens vindos do skincare e da dieta. */
export const shoppingModule: AppModule = {
  path: '/compras',
  label: 'Lista de compras',
  icon: ShoppingBasket,
}

/** Abas fixas da navegação inferior; o resto fica em "Mais". */
export const bottomNavPaths = ['/', '/agenda', '/estudos', '/metas']

export const moreIcon = Ellipsis
