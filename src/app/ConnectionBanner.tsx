import { useMutationState } from '@tanstack/react-query'
import { CloudOff, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { OFFLINE_KEY, onSyncFailure } from '../lib/offline/actions'
import { useOnline } from '../lib/offline/connection'

function queueText(count: number): string {
  if (count === 0) return 'O que você marcar ou anotar fica guardado e é enviado depois.'
  return count === 1
    ? '1 mudança guardada, para enviar quando a conexão voltar.'
    : `${count} mudanças guardadas, para enviar quando a conexão voltar.`
}

/** Avisa que está sem internet e o que não pôde ser enviado depois. */
export function ConnectionBanner() {
  const online = useOnline()
  const waiting = useMutationState({
    filters: { mutationKey: [OFFLINE_KEY], status: 'pending' },
  }).length
  const [refused, setRefused] = useState<string[]>([])

  useEffect(() => onSyncFailure((label) => setRefused((list) => [...list, label])), [])

  return (
    <>
      <div role="status" aria-label="Conexão">
        {!online && (
          <p className="flex items-start gap-2 border-b border-line bg-lavender-mist px-5 py-2.5 text-sm md:px-10">
            <CloudOff
              size={16}
              strokeWidth={1.8}
              aria-hidden="true"
              className="mt-0.5 shrink-0 text-plum"
            />
            <span>
              <strong className="font-semibold">Sem internet.</strong> Você está vendo os últimos
              dados salvos. {queueText(waiting)}
            </span>
          </p>
        )}
      </div>
      {refused.length > 0 && (
        <div
          role="alert"
          className="flex items-start gap-2 border-b border-line bg-rose-wash px-5 py-2.5 text-sm md:px-10"
        >
          <div className="flex-1">
            <p>Não deu para salvar o que você fez sem internet:</p>
            <ul className="list-disc pl-5">
              {refused.map((label, i) => (
                <li key={i}>{label}</li>
              ))}
            </ul>
          </div>
          <button
            type="button"
            onClick={() => setRefused([])}
            aria-label="Fechar aviso"
            className="flex size-11 shrink-0 items-center justify-center rounded-xl hover:bg-surface"
          >
            <X size={16} strokeWidth={1.8} aria-hidden="true" />
          </button>
        </div>
      )}
    </>
  )
}
