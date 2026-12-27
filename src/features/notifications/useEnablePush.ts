import { useState } from 'react'
import { useToast } from '../../ui/useToast'
import { enablePush } from './push'

export function useEnablePush() {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  async function enable() {
    setBusy(true)
    try {
      if ((await enablePush()) === 'on') toast.show('Notificações ligadas neste aparelho.')
    } catch {
      toast.show('Não deu para ligar as notificações agora. Tente de novo.')
    } finally {
      setBusy(false)
    }
  }
  return { enable, busy }
}
