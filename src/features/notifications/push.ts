/** Notificações neste aparelho: permissão do navegador e inscrição no push. */
import { useSyncExternalStore } from 'react'
import { deleteDevice, type DeviceKeys, saveDevice } from './api'

/** Par da VAPID_PRIVATE_KEY guardada nos segredos da Edge Function. É pública. */
const VAPID_PUBLIC_KEY =
  'BMISZeZgMQe_I3Q2JquNXZ9aSCybtUVULXVKA1AfljmrCbz_WgRkmDSIFzrTtOg9-mtJD-hTlRbW7S902bSGvGY'

export type PushState =
  | 'loading'
  /** O navegador não tem push (no iPhone, só depois de instalar o app). */
  | 'unsupported'
  /** A pessoa bloqueou: só ela pode liberar, nas configurações do navegador. */
  | 'blocked'
  | 'off'
  | 'on'

let state: PushState = 'loading'
const listeners = new Set<() => void>()
function setState(next: PushState) {
  state = next
  listeners.forEach((l) => l())
}

export function usePushState(): PushState {
  return useSyncExternalStore(
    (onChange) => {
      listeners.add(onChange)
      return () => listeners.delete(onChange)
    },
    () => state,
  )
}

const supported = () =>
  'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

async function currentSubscription(): Promise<PushSubscription | null> {
  const registration = await navigator.serviceWorker.getRegistration()
  return (await registration?.pushManager.getSubscription()) ?? null
}

function keysOf(subscription: PushSubscription): DeviceKeys {
  const { endpoint, keys } = subscription.toJSON()
  if (!endpoint || !keys?.p256dh || !keys.auth) throw new Error('Inscrição incompleta.')
  return { endpoint, p256dh: keys.p256dh, auth: keys.auth }
}

const save = (subscription: PushSubscription) =>
  saveDevice(keysOf(subscription), Intl.DateTimeFormat().resolvedOptions().timeZone)

function keyBytes(): Uint8Array<ArrayBuffer> {
  const base64 = VAPID_PUBLIC_KEY.replaceAll('-', '+').replaceAll('_', '/')
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
}

function usesCurrentKey(subscription: PushSubscription): boolean {
  const key = subscription.options?.applicationServerKey
  if (!key) return true
  const mine = keyBytes()
  const theirs = new Uint8Array(key)
  return theirs.length === mine.length && theirs.every((byte, i) => byte === mine[i])
}

/**
 * Ao abrir o app: descobre como este aparelho está e renova a inscrição, porque
 * o navegador pode trocar o endereço e a pessoa pode ter mudado de fuso.
 */
export async function syncPush(): Promise<void> {
  if (!supported()) return setState('unsupported')
  if (Notification.permission === 'denied') return setState('blocked')
  try {
    let subscription = await currentSubscription()
    if (!subscription || Notification.permission !== 'granted') return setState('off')
    if (!usesCurrentKey(subscription)) {
      await subscription.unsubscribe()
      subscription = await subscribe()
    }
    setState('on')
    await save(subscription)
  } catch {
    // Sem internet, por exemplo: a próxima abertura tenta de novo.
    if (state === 'loading') setState('off')
  }
}

async function subscribe(): Promise<PushSubscription> {
  const registration = await navigator.serviceWorker.getRegistration()
  if (!registration) throw new Error('O app ainda não terminou de instalar.')
  return registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: keyBytes(),
  })
}

/** Pede a permissão e inscreve. Chame só a partir de um toque da pessoa. */
export async function enablePush(): Promise<PushState> {
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') {
    setState(permission === 'denied' ? 'blocked' : 'off')
    return state
  }
  const subscription = (await currentSubscription()) ?? (await subscribe())
  try {
    await save(subscription)
  } catch (error) {
    await subscription.unsubscribe().catch(() => {})
    setState('off')
    throw error
  }
  setState('on')
  return state
}

export async function disablePush(): Promise<void> {
  const subscription = await currentSubscription()
  if (subscription) {
    // Cancelar no navegador já basta para nada mais chegar; a linha no banco
    // sairia sozinha no próximo envio.
    await subscription.unsubscribe()
    await deleteDevice(subscription.endpoint).catch(() => {})
  }
  setState('off')
}

/** Ao sair da conta, este aparelho para de receber os avisos dela. */
export async function forgetPushDevice(): Promise<void> {
  if (!supported()) return
  await disablePush().catch(() => {})
}
