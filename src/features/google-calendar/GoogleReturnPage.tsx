import { useEffect, useRef } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { useToast } from '../../ui/useToast'
import { errorText, useFinishConnection } from './hooks'

/** Volta da tela de permissão do Google: termina a conexão e segue para Configurações. */
export function GoogleReturnPage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const toast = useToast()
  const { mutateAsync } = useFinishConnection()
  const started = useRef(false)

  useEffect(() => {
    // O código do Google vale uma vez só.
    if (started.current) return
    started.current = true
    const code = params.get('code')
    const state = params.get('state')
    const finish = async () => {
      if (!code || !state) return 'Tudo bem, nada foi conectado.'
      try {
        await mutateAsync({ code, state })
        return 'Google Agenda conectado. Em poucos minutos tudo aparece dos dois lados.'
      } catch (error) {
        return errorText(error)
      }
    }
    void finish().then((message) => {
      toast.show(message)
      // Troca o endereço, que ainda tem o código, em vez de deixar no histórico.
      void navigate('/configuracoes', { replace: true })
    })
  }, [params, navigate, toast, mutateAsync])

  return (
    <p role="status" className="text-muted">
      Terminando de conectar o Google Agenda…
    </p>
  )
}
