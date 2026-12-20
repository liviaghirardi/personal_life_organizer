import { useState } from 'react'

type AvatarProps = {
  name: string | null
  src?: string | null
  size?: number
}

/** Foto da conta ou, sem foto, a inicial do nome em lavanda. */
export function Avatar({ name, src, size = 34 }: AvatarProps) {
  const [failed, setFailed] = useState(false)
  const style = { width: size, height: size }

  if (src && !failed) {
    return (
      <img
        src={src}
        alt=""
        style={style}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="shrink-0 rounded-full object-cover"
      />
    )
  }

  return (
    <span
      aria-hidden="true"
      style={style}
      className="flex shrink-0 items-center justify-center rounded-full bg-lavender-mist font-display text-[13px] font-semibold text-plum"
    >
      {name?.[0]?.toUpperCase() ?? 'L'}
    </span>
  )
}
