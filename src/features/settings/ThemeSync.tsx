import { useEffect } from 'react'
import { applyTheme, toTheme } from '../../lib/theme'
import { useProfile } from './hooks'

/** Aplica o tema escolhido no perfil, em qualquer aparelho. */
export function ThemeSync() {
  const theme = useProfile().data?.theme
  useEffect(() => {
    if (theme) applyTheme(toTheme(theme))
  }, [theme])
  return null
}
