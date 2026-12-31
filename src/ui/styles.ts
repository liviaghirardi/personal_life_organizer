/** Classes dos componentes base, para quando o elemento precisa ser outro (um Link, por exemplo). */

const BUTTON =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl text-sm disabled:opacity-60'

const VARIANTS = {
  /** A ação principal da tela ou do formulário. */
  primary: 'bg-plum font-medium text-on-accent hover:bg-deep-aubergine',
  /** Uma ação ao lado da principal. */
  secondary: 'border border-line bg-surface font-medium hover:border-soft-lilac',
  /** Cancelar, fechar, voltar atrás. */
  quiet: 'hover:bg-porcelain',
  /** Excluir. Sempre com uma confirmação depois. */
  danger: 'text-plum hover:bg-rose-dust/15',
}

const SIZES = { sm: 'px-3', md: 'px-4', lg: 'px-5' }

export type ButtonLook = { variant?: keyof typeof VARIANTS; size?: keyof typeof SIZES }

export const buttonClass = ({ variant = 'primary', size = 'md' }: ButtonLook = {}) =>
  `${BUTTON} ${VARIANTS[variant]} ${SIZES[size]}`

/** Campo de texto, número, data ou lista. */
export const field = 'min-h-11 w-full rounded-xl border border-line bg-surface px-3'

export const card = 'rounded-card border border-line bg-surface'
