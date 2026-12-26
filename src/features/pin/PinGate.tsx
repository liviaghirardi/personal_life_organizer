import { LockKeyhole } from 'lucide-react'
import { type FormEvent, type ReactNode, useId, useState } from 'react'
import { useAuth } from '../../lib/auth'
import { useToast } from '../../ui/useToast'
import { usePin } from './hooks'
import { removePin, verifyPin, wrongPinText } from './pin'
import { PinField } from './PinField'

/**
 * Pede o PIN antes de mostrar a seção. Enquanto está fechada, o conteúdo nem
 * é montado, então os dados dela não são buscados.
 */
export function PinGate({
  title,
  level = 1,
  children,
}: {
  title: string
  /** 1 para uma tela inteira, 2 para uma parte dela. */
  level?: 1 | 2
  children: ReactNode
}) {
  const { locked } = usePin()
  return locked ? <LockedCard title={title} level={level} /> : children
}

function LockedCard({ title, level }: { title: string; level: 1 | 2 }) {
  const id = useId()
  const { userId } = usePin()
  const { signOut } = useAuth()
  const toast = useToast()
  const [pin, setPin] = useState('')
  const [error, setError] = useState<string | undefined>()
  const [checking, setChecking] = useState(false)
  const [forgot, setForgot] = useState(false)
  const Heading = level === 1 ? 'h1' : 'h2'

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!pin) {
      setError('Digite o PIN.')
      return
    }
    setChecking(true)
    const result = await verifyPin(userId, pin)
    if (result.ok) return
    setChecking(false)
    setPin('')
    setError(wrongPinText(result))
    document.getElementById(`${id}-pin`)?.focus()
  }

  async function onForgot() {
    try {
      // Só tira o PIN depois de sair: para voltar, é preciso entrar na conta.
      await signOut()
      removePin(userId)
    } catch {
      toast.show('Não deu para sair agora. Tente de novo.')
    }
  }

  return (
    <section
      aria-labelledby={`${id}-title`}
      className="rounded-card border border-line bg-surface p-5"
    >
      <div className="mx-auto flex max-w-xs flex-col gap-4 py-4">
        <div className="flex flex-col items-center gap-2 text-center">
          <LockKeyhole size={28} strokeWidth={1.5} aria-hidden="true" className="text-orchid" />
          <Heading id={`${id}-title`} className="font-display text-lg font-semibold">
            {title}
          </Heading>
          <p className="text-sm text-muted">Digite seu PIN para abrir.</p>
        </div>
        <form onSubmit={onSubmit} noValidate className="flex flex-col gap-3">
          <PinField
            id={`${id}-pin`}
            label="PIN"
            value={pin}
            onChange={(v) => {
              setPin(v)
              setError(undefined)
            }}
            error={error}
          />
          <button
            type="submit"
            disabled={checking}
            className="min-h-11 rounded-xl bg-plum px-5 text-sm font-medium text-on-accent hover:bg-deep-aubergine disabled:opacity-60"
          >
            {checking ? 'Conferindo…' : 'Abrir'}
          </button>
        </form>
        {forgot ? (
          <div
            role="group"
            aria-label="Esqueci o PIN"
            className="flex flex-col gap-3 rounded-xl border border-line p-3 text-sm"
          >
            <p>
              Para tirar o PIN, saia e entre de novo na sua conta. Seus dados continuam guardados.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setForgot(false)}
                className="min-h-11 rounded-xl px-3"
              >
                Voltar
              </button>
              <button
                type="button"
                onClick={() => void onForgot()}
                className="min-h-11 rounded-xl border border-line px-3 text-plum hover:border-soft-lilac"
              >
                Sair e tirar o PIN
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setForgot(true)}
            className="min-h-11 text-sm text-plum underline-offset-4 hover:underline"
          >
            Esqueci o PIN
          </button>
        )}
      </div>
    </section>
  )
}
