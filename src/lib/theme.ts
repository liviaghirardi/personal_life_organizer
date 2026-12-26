/**
 * Tema do app. A escolha fica no perfil; uma cópia no aparelho evita o piscar
 * de tela clara ao abrir (lida pelo script do index.html). As cores estão em
 * index.css, em :root[data-theme='escuro'].
 */
export const THEMES = ['claro', 'escuro', 'sistema'] as const
export type Theme = (typeof THEMES)[number]

const KEY = 'lune:theme'
const BAR_COLOR = { claro: '#FAF8FA', escuro: '#1c161f' }

function systemDark(): MediaQueryList | null {
  return typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-color-scheme: dark)')
    : null
}

export function toTheme(value: string | null | undefined): Theme {
  return THEMES.find((t) => t === value) ?? 'claro'
}

export function applyTheme(theme: Theme) {
  localStorage.setItem(KEY, theme)
  const dark = theme === 'escuro' || (theme === 'sistema' && Boolean(systemDark()?.matches))
  if (dark) document.documentElement.dataset.theme = 'escuro'
  else delete document.documentElement.dataset.theme
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', dark ? BAR_COLOR.escuro : BAR_COLOR.claro)
}

/** Com "sistema", acompanha o aparelho quando ele muda de claro para escuro. */
export function followSystemTheme() {
  systemDark()?.addEventListener('change', () => {
    const theme = toTheme(localStorage.getItem(KEY))
    if (theme === 'sistema') applyTheme(theme)
  })
}
