type LogoProps = {
  /** Mostra só a lua, sem o nome (menu recolhido). */
  compact?: boolean
  /** lg: tela de login. */
  size?: 'md' | 'lg'
  className?: string
}

export function Logo({ compact = false, size = 'md', className = '' }: LogoProps) {
  const icon = size === 'lg' ? 40 : 26
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <svg
        width={icon}
        height={icon}
        viewBox="0 0 32 32"
        role="img"
        aria-label="LUNÉ"
        className="shrink-0"
      >
        <path d="M19.5 4.5a11.5 11.5 0 1 0 8 19.4A9.6 9.6 0 0 1 19.5 4.5z" fill="#9871AE" />
        <path d="M25.5 5l.7 1.6 1.6.7-1.6.7-.7 1.6-.7-1.6-1.6-.7 1.6-.7z" fill="#C5A9D7" />
      </svg>
      {!compact && (
        <span
          aria-hidden="true"
          className={`font-logo font-semibold tracking-[.06em] ${size === 'lg' ? 'text-[34px]' : 'text-[22px]'}`}
        >
          LUNÉ
        </span>
      )}
    </span>
  )
}
