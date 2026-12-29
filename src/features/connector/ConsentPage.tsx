import { Check, X } from 'lucide-react'
import { useEffect } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Logo } from '../../ui/Logo'
import { leaveTo, useAnswer, useAuthorization } from './api'

const CAN = [
  'Ver sua agenda e o que ficou para trás',
  'Ver a caixa de entrada e anotar nela',
  'Criar, editar e concluir itens da agenda',
  'Ver seus concursos e reajustar o cronograma',
]
const CANNOT = [
  'Abrir Financeiro, Saúde, Diário e os outros módulos',
  'Ver suas senhas, seu PIN ou sua conta Google',
]

/** Pergunta se outro aplicativo (o Claude) pode usar o LUNÉ em nome da pessoa. */
export function ConsentPage() {
  const [params] = useSearchParams()
  const id = params.get('authorization_id')
  const { data, isError } = useAuthorization(id)

  useEffect(() => {
    document.title = 'Permitir acesso · LUNÉ'
  }, [])
  // Já tinha permitido: volta direto.
  useEffect(() => {
    if (data && 'redirect_url' in data) leaveTo(data.redirect_url)
  }, [data])

  return (
    <main className="flex min-h-full items-center justify-center px-6 py-8 pt-safe pb-safe">
      <div className="w-full max-w-md">
        <div className="text-center">
          <Logo size="lg" />
        </div>
        <div className="mt-8 rounded-card border border-line bg-surface p-6">
          {!id || isError ? (
            <>
              <h1 className="font-display text-xl font-semibold">Este pedido não vale mais</h1>
              <p className="mt-2 text-sm text-muted">
                Volte ao aplicativo que você queria conectar e comece de novo por lá.
              </p>
              <Link
                to="/"
                className="mt-4 inline-flex min-h-11 items-center font-medium text-plum underline-offset-4 hover:underline"
              >
                Ir para o LUNÉ
              </Link>
            </>
          ) : data && 'authorization_id' in data ? (
            <Question
              id={data.authorization_id}
              app={data.client.name}
              site={hostOf(data.redirect_uri)}
              email={data.user.email}
            />
          ) : (
            <p role="status" className="text-muted">
              Conferindo o pedido…
            </p>
          )}
        </div>
      </div>
    </main>
  )
}

function hostOf(url: string) {
  try {
    return new URL(url).host
  } catch {
    return url
  }
}

function Question({
  id,
  app,
  site,
  email,
}: {
  id: string
  app: string
  site: string
  email: string
}) {
  const answer = useAnswer(id)
  const busy = answer.isPending || answer.isSuccess
  return (
    <>
      <h1 className="font-display text-xl font-semibold">Permitir que {app} use seu LUNÉ?</h1>
      <p className="mt-2 text-sm text-muted">
        Você está na conta {email}. Depois da resposta, você volta para{' '}
        <strong className="font-medium text-deep-aubergine">{site}</strong>.
      </p>

      <h2 className="mt-5 text-sm font-medium">Vai poder</h2>
      <ul className="mt-2 flex flex-col gap-2 text-sm">
        {CAN.map((text) => (
          <li key={text} className="flex gap-2">
            <Check size={18} strokeWidth={1.8} aria-hidden="true" className="shrink-0 text-plum" />
            {text}
          </li>
        ))}
      </ul>
      <h2 className="mt-5 text-sm font-medium">Não vai poder</h2>
      <ul className="mt-2 flex flex-col gap-2 text-sm">
        {CANNOT.map((text) => (
          <li key={text} className="flex gap-2">
            <X size={18} strokeWidth={1.8} aria-hidden="true" className="shrink-0 text-muted" />
            {text}
          </li>
        ))}
      </ul>
      <p className="mt-4 text-sm text-muted">
        Contas e consultas aparecem na agenda pelo nome, como você já vê por lá. Para tirar o
        acesso, vá em Configurações.
      </p>

      {answer.isError && (
        <p role="alert" className="mt-4 text-sm text-plum">
          Não deu para responder agora. Tente de novo.
        </p>
      )}
      <div className="mt-6 flex flex-wrap justify-end gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => answer.mutate(false)}
          className="min-h-11 rounded-xl border border-line px-5 text-sm hover:border-soft-lilac disabled:opacity-60"
        >
          Recusar
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => answer.mutate(true)}
          className="min-h-11 rounded-xl bg-plum px-5 text-sm font-medium text-on-accent hover:bg-deep-aubergine disabled:opacity-60"
        >
          Permitir
        </button>
      </div>
    </>
  )
}
