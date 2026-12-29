import { reloadOnStaleVersion } from './staleVersion'

const reload = vi.fn()

/** Diz se o app resolveu sozinho (recarregou) ou deixou o erro aparecer. */
function missingFile() {
  const event = new Event('vite:preloadError', { cancelable: true })
  window.dispatchEvent(event)
  return event.defaultPrevented
}

describe('tela que não existe mais depois de um deploy', () => {
  beforeAll(() => reloadOnStaleVersion(reload))
  beforeEach(() => {
    sessionStorage.clear()
    reload.mockClear()
  })
  afterEach(() => vi.restoreAllMocks())

  it('recarrega para pegar a versão nova, sem entrar em laço', () => {
    expect(missingFile()).toBe(true)
    expect(missingFile()).toBe(false)
    expect(reload).toHaveBeenCalledOnce()
  })

  it('sem internet, deixa a tela de erro explicar', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    expect(missingFile()).toBe(false)
    expect(reload).not.toHaveBeenCalled()
  })
})
