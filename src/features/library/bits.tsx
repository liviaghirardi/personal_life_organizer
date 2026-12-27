import { Star } from 'lucide-react'
import { useId } from 'react'
import type { Book } from '../../lib/db'

/** Capa simples com a cor escolhida. O texto é sempre escuro: as cores são claras nos dois temas. */
export function BookCover({ book, className }: { book: Book; className: string }) {
  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 flex-col justify-between overflow-hidden rounded-lg p-2.5 text-[#382c40] shadow-[inset_6px_0_0_rgb(56_44_64/0.06)] ${className}`}
      style={{ backgroundColor: book.color }}
    >
      <span className="line-clamp-4 font-logo text-lg leading-none font-medium break-words italic">
        {book.title}
      </span>
      <span className="truncate text-[10px] tracking-wide uppercase">{book.author}</span>
    </span>
  )
}

export function Rating({ value }: { value: number }) {
  return (
    <span role="img" aria-label={`Nota ${value} de 5`} className="flex gap-0.5">
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          size={13}
          strokeWidth={1.6}
          aria-hidden="true"
          className={n <= value ? 'fill-orchid text-orchid' : 'text-mist-strong'}
        />
      ))}
    </span>
  )
}

/** Nota de 1 a 5, ou nenhuma. */
export function RatingField({
  value,
  onChange,
}: {
  value: number | null
  onChange: (value: number | null) => void
}) {
  const id = useId()
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm text-muted">
        Nota <span className="text-muted/80">(opcional)</span>
      </legend>
      <div className="flex flex-wrap items-center gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <label key={n} className="cursor-pointer">
            <input
              type="radio"
              name={`${id}-nota`}
              checked={value === n}
              onChange={() => onChange(n)}
              className="peer sr-only"
            />
            <span className="flex size-11 items-center justify-center rounded-xl peer-focus-visible:outline-2 peer-focus-visible:outline-plum">
              <Star
                size={24}
                strokeWidth={1.6}
                aria-hidden="true"
                className={n <= (value ?? 0) ? 'fill-orchid text-orchid' : 'text-mist-strong'}
              />
            </span>
            <span className="sr-only">{n === 1 ? '1 estrela' : `${n} estrelas`}</span>
          </label>
        ))}
        {value !== null && (
          <button
            type="button"
            onClick={() => onChange(null)}
            className="min-h-11 rounded-xl px-3 text-sm text-plum hover:bg-porcelain"
          >
            Tirar nota
          </button>
        )}
      </div>
    </fieldset>
  )
}

export function FormActions({ saving, onClose }: { saving: boolean; onClose: () => void }) {
  return (
    <div className="flex justify-end gap-2">
      <button type="button" onClick={onClose} className="min-h-11 rounded-xl px-4 text-sm">
        Cancelar
      </button>
      <button
        type="submit"
        disabled={saving}
        className="min-h-11 rounded-xl bg-plum px-5 text-sm font-medium text-on-accent hover:bg-deep-aubergine disabled:opacity-60"
      >
        {saving ? 'Salvando…' : 'Salvar'}
      </button>
    </div>
  )
}

export function ServerError({ show }: { show: boolean }) {
  if (!show) return null
  return (
    <p role="alert" className="text-sm text-plum">
      Não deu para salvar agora. Confira sua conexão e tente de novo.
    </p>
  )
}
