import { hasPin, isLocked, lock, pinProblem, removePin, setPin, verifyPin, waitText } from './pin'

const KEY = 'lune:pin:u1'

beforeEach(() => {
  localStorage.clear()
  lock()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 23, 10, 0))
})
afterEach(() => vi.useRealTimers())

describe('PIN local', () => {
  it('recusa PIN curto, com letras ou fácil demais', () => {
    expect(pinProblem('123')).toMatch(/4 a 8/)
    expect(pinProblem('12a4')).toMatch(/4 a 8/)
    expect(pinProblem('1111')).toMatch(/menos fácil/)
    expect(pinProblem('1234')).toMatch(/menos fácil/)
    expect(pinProblem('4321')).toMatch(/menos fácil/)
    expect(pinProblem('2580')).toBeNull()
  })

  it('nunca guarda o PIN em texto puro, e cada um tem o próprio sal', async () => {
    await setPin('u1', '25807391')
    const first = localStorage.getItem(KEY)!
    expect(JSON.stringify({ ...localStorage })).not.toContain('25807391')
    expect(first).not.toContain(btoa('25807391'))
    await setPin('u1', '25807391')
    const second = localStorage.getItem(KEY)!
    expect(JSON.parse(second).salt).not.toBe(JSON.parse(first).salt)
    expect(JSON.parse(second).hash).not.toBe(JSON.parse(first).hash)
  })

  it('abre com o PIN certo, e só para a conta dele', async () => {
    await setPin('u1', '2580')
    lock()
    expect(isLocked('u1')).toBe(true)
    expect(await verifyPin('u1', '2581')).toEqual({ ok: false, waitMs: 0 })
    expect(isLocked('u1')).toBe(true)
    expect(await verifyPin('u1', '2580')).toEqual({ ok: true })
    expect(isLocked('u1')).toBe(false)
    expect(hasPin('u2')).toBe(false)
    removePin('u1')
    expect(hasPin('u1')).toBe(false)
  })

  it('depois de 5 erros pede uma pausa, que dobra, e vale até para o PIN certo', async () => {
    await setPin('u1', '2580')
    lock()
    for (let i = 0; i < 4; i++) await verifyPin('u1', '0000')
    expect(await verifyPin('u1', '0000')).toEqual({ ok: false, waitMs: 30_000 })
    expect(await verifyPin('u1', '2580')).toEqual({ ok: false, waitMs: 30_000 })
    vi.setSystemTime(Date.now() + 30_000)
    expect(await verifyPin('u1', '0000')).toEqual({ ok: false, waitMs: 60_000 })
    vi.setSystemTime(Date.now() + 60_000)
    expect(await verifyPin('u1', '2580')).toEqual({ ok: true })
    // Acertar zera a contagem.
    expect(await verifyPin('u1', '0000')).toEqual({ ok: false, waitMs: 0 })
  })

  it('registro estragado continua fechado', async () => {
    localStorage.setItem(KEY, '{x')
    expect(isLocked('u1')).toBe(true)
    expect(await verifyPin('u1', '2580')).toEqual({ ok: false, waitMs: 0 })
  })

  it('texto da espera', () => {
    expect(waitText(30_000)).toBe('30 segundos')
    expect(waitText(60_000)).toBe('1 minuto')
    expect(waitText(61_000)).toBe('2 minutos')
  })
})
