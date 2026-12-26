import { useState } from 'react'

type AvatarProps = {
  name: string | null
  src?: string | null
  size?: number
}

/** Foto da conta ou, sem foto, a inicial do nome em lavanda. */
export function Avatar({ name, src, size = 34 }: AvatarProps) {
  // Guarda qual endereço falhou: se a foto mudar, tenta de novo.
  const [failed, setFailed] = useState<string | null>(null)
  const style = { width: size, height: size }

  if (src && failed !== src) {
    return (
      <img
        src={src}
        alt=""
        style={style}
        referrerPolicy="no-referrer"
        onError={() => setFailed(src)}
        className="shrink-0 rounded-full object-cover"
      />
    )
  }

  return (
    <span
      aria-hidden="true"
      style={{ ...style, fontSize: Math.round(size * 0.38) }}
      className="flex shrink-0 items-center justify-center rounded-full bg-lavender-mist font-display font-semibold text-plum"
    >
      {name?.[0]?.toUpperCase() ?? 'L'}
    </span>
  )
}
