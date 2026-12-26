/**
 * PIN local: esconde Financeiro, Médicos e Diário de quem pegar o aparelho.
 *
 * Fica só neste aparelho, por conta. O PIN nunca é salvo: guardamos o
 * resultado do PBKDF2 com um sal aleatório. É uma proteção contra olhares
 * curiosos, não criptografia: os dados continuam protegidos pelo login e pelo
 * RLS, e quem domina as ferramentas do navegador consegue apagar este registro.
 */
const ITERATIONS = 600_000
/** Erros seguidos antes de pedir uma pausa. */
export const FREE_TRIES = 5
const FIRST_PAUSE_MS = 30_000
const MAX_PAUSE_MS = 15 * 60_000
/** Sem uso por este tempo, as seções voltam a pedir o PIN. */
export const IDLE_MS = 5 * 60_000

type PinRecord = {
  salt: string
  iterations: number
  hash: string
  /** Erros seguidos. */
  failures: number
  /** Até quando esperar para tentar de novo (ms). */
  blockedUntil: number
}

export type VerifyResult = { ok: true } | { ok: false; waitMs: number }

const storageKey = (userId: string) => `lune:pin:${userId}`

/** Motivo para recusar o PIN escolhido; null se estiver tudo certo. */
export function pinProblem(pin: string): string | null {
  if (!/^\d{4,8}$/.test(pin)) return 'Use de 4 a 8 números.'
  if (/^(\d)\1+$/.test(pin) || '01234567890'.includes(pin) || '09876543210'.includes(pin)) {
    return 'Escolha um PIN menos fácil de adivinhar.'
  }
  return null
}

// ------------------------------------------------------------------- hash

const toBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes))
const fromBase64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0))

async function derive(pin: string, salt: Uint8Array<ArrayBuffer>, iterations: number) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, [
    'deriveBits',
  ])
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    key,
    256,
  )
  return toBase64(new Uint8Array(bits))
}

// ------------------------------------------------------------------- estado

const listeners = new Set<() => void>()
/** Conta que já digitou o PIN nesta aba; some ao recarregar. */
let unlockedFor: string | null = null

function emit() {
  for (const listener of listeners) listener()
}

export function subscribe(listener: () => void) {
  listeners.add(listener)
  // Outra aba criou, trocou ou tirou o PIN.
  window.addEventListener('storage', listener)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', listener)
  }
}

export function hasPin(userId: string): boolean {
  return localStorage.getItem(storageKey(userId)) !== null
}

export function isLocked(userId: string): boolean {
  return hasPin(userId) && unlockedFor !== userId
}

export function lock() {
  if (unlockedFor === null) return
  unlockedFor = null
  emit()
}

function read(userId: string): PinRecord | null {
  try {
    return JSON.parse(localStorage.getItem(storageKey(userId)) ?? 'null') as PinRecord | null
  } catch {
    return null
  }
}

function write(userId: string, record: PinRecord) {
  localStorage.setItem(storageKey(userId), JSON.stringify(record))
}

/** Cria ou troca o PIN. Quem acabou de definir já fica com as seções abertas. */
export async function setPin(userId: string, pin: string): Promise<void> {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const hash = await derive(pin, salt, ITERATIONS)
  write(userId, {
    salt: toBase64(salt),
    iterations: ITERATIONS,
    hash,
    failures: 0,
    blockedUntil: 0,
  })
  unlockedFor = userId
  emit()
}

export function removePin(userId: string) {
  localStorage.removeItem(storageKey(userId))
  unlockedFor = null
  emit()
}

function pauseAfter(failures: number): number {
  if (failures < FREE_TRIES) return 0
  return Math.min(FIRST_PAUSE_MS * 2 ** (failures - FREE_TRIES), MAX_PAUSE_MS)
}

/** Confere o PIN e, se estiver certo, abre as seções. */
export async function verifyPin(userId: string, pin: string): Promise<VerifyResult> {
  const record = read(userId)
  // Registro ilegível: continua fechado; a saída é "Esqueci o PIN".
  if (!record?.hash || !record.salt) return { ok: false, waitMs: 0 }
  const now = Date.now()
  if (record.blockedUntil > now) return { ok: false, waitMs: record.blockedUntil - now }

  // Conta a tentativa antes de conferir: recarregar a página no meio não a apaga.
  const failures = record.failures + 1
  const waitMs = pauseAfter(failures)
  write(userId, { ...record, failures, blockedUntil: waitMs ? now + waitMs : 0 })

  const hash = await derive(pin, fromBase64(record.salt), record.iterations)
  if (hash !== record.hash) return { ok: false, waitMs }
  write(userId, { ...record, failures: 0, blockedUntil: 0 })
  unlockedFor = userId
  emit()
  return { ok: true }
}

/** "30 segundos", "2 minutos". */
export function waitText(ms: number): string {
  const seconds = Math.ceil(ms / 1000)
  if (seconds < 60) return `${seconds} ${seconds === 1 ? 'segundo' : 'segundos'}`
  const minutes = Math.ceil(seconds / 60)
  return `${minutes} ${minutes === 1 ? 'minuto' : 'minutos'}`
}

export function wrongPinText(result: { waitMs: number }): string {
  return result.waitMs > 0
    ? `Esse não é o PIN. Espere ${waitText(result.waitMs)} para tentar de novo.`
    : 'Esse não é o PIN. Tente de novo.'
}
