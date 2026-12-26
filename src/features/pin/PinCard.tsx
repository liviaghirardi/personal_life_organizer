import { type FormEvent, useId, useState } from 'react'
import { Dialog } from '../../ui/Dialog'
import { useToast } from '../../ui/useToast'
import { usePin } from './hooks'
import { pinProblem, removePin, setPin, verifyPin, wrongPinText } from './pin'
import { PinField } from './PinField'

type Mode = 'create' | 'change' | 'remove'
const TITLES: Record<Mode, string> = {
  create: 'Criar PIN',
  change: 'Trocar PIN',
  remove: 'Tirar PIN',
}

/** Configurações: criar, trocar ou tirar o PIN deste aparelho. */
export function PinCard() {
  const id = useId()
  const { enabled } = usePin()
  const [mode, setMode] = useState<Mode | null>(null)
  const button =
    'min-h-11 rounded-xl border border-line px-4 text-sm text-plum hover:border-soft-lilac'

  return (
    <section
      aria-labelledby={`${id}-title`}
      className="rounded-card border border-line bg-surface p-5"
    >
      <h2 id={`${id}-title`} className="font-display text-base font-semibold">
        PIN
      </h2>
      <p className="mt-1 text-sm text-muted">
        {enabled
          ? 'Financeiro, Médicos e Diário pedem o PIN neste aparelho, e de novo após 5 minutos sem uso.'
          : 'Peça um PIN para abrir Financeiro, Médicos e Diário neste aparelho.'}{' '}
        Contas e consultas continuam aparecendo na agenda.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {enabled ? (
          <>
            <button type="button" onClick={() => setMode('change')} className={button}>
              Trocar PIN
            </button>
            <button type="button" onClick={() => setMode('remove')} className={button}>
              Tirar PIN
            </button>
          </>
        ) : (
          <button type="button" onClick={() => setMode('create')} className={button}>
            Criar PIN
          </button>
        )}
      </div>
      {mode && <PinDialog mode={mode} onClose={() => setMode(null)} />}
    </section>
  )
}

type Errors = Partial<Record<'current' | 'next' | 'again', string>>

function PinDialog({ mode, onClose }: { mode: Mode; onClose: () => void }) {
  const id = useId()
  const { userId } = usePin()
  const toast = useToast()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [again, setAgain] = useState('')
  const [errors, setErrors] = useState<Errors>({})
  const [failed, setFailed] = useState(false)
  const [saving, setSaving] = useState(false)

  function fail(found: Errors) {
    setErrors(found)
    document.getElementById(`${id}-${Object.keys(found)[0]}`)?.focus()
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const found: Errors = {}
    if (mode !== 'create' && !current) found.current = 'Digite o PIN atual.'
    if (mode !== 'remove') {
      const problem = pinProblem(next)
      if (problem) found.next = problem
      else if (next !== again) found.again = 'Os dois PINs estão diferentes.'
    }
    if (Object.keys(found).length > 0) return fail(found)

    setErrors({})
    setFailed(false)
    setSaving(true)
    try {
      if (mode !== 'create') {
        const result = await verifyPin(userId, current)
        if (!result.ok) {
          setCurrent('')
          fail({ current: wrongPinText(result) })
          return
        }
      }
      if (mode === 'remove') removePin(userId)
      else await setPin(userId, next)
      toast.show(
        { create: 'PIN criado.', change: 'PIN trocado.', remove: 'PIN tirado deste aparelho.' }[
          mode
        ],
      )
      onClose()
    } catch {
      setFailed(true)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog title={TITLES[mode]} onClose={onClose}>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        {mode !== 'create' && (
          <PinField
            id={`${id}-current`}
            label="PIN atual"
            value={current}
            onChange={setCurrent}
            error={errors.current}
            autoFocus
          />
        )}
        {mode !== 'remove' && (
          <>
            <PinField
              id={`${id}-next`}
              label="Novo PIN (4 a 8 números)"
              value={next}
              onChange={setNext}
              error={errors.next}
              autoFocus={mode === 'create'}
            />
            <PinField
              id={`${id}-again`}
              label="Repita o novo PIN"
              value={again}
              onChange={setAgain}
              error={errors.again}
            />
          </>
        )}
        {failed && (
          <p role="alert" className="text-sm text-plum">
            Não deu para salvar o PIN neste navegador. Tente de novo.
          </p>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="min-h-11 rounded-xl px-4 text-sm">
            Cancelar
          </button>
          <button
            type="submit"
            disabled={saving}
            className="min-h-11 rounded-xl bg-plum px-5 text-sm font-medium text-on-accent hover:bg-deep-aubergine disabled:opacity-60"
          >
            {saving ? 'Salvando…' : TITLES[mode]}
          </button>
        </div>
      </form>
    </Dialog>
  )
}
