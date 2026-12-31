import { celebrate } from './celebrate'

const stars = () => document.querySelectorAll('.celebration-star')

function box(rect: Partial<DOMRect>) {
  const el = document.createElement('button')
  el.getBoundingClientRect = () => ({ left: 0, top: 0, width: 0, height: 0, ...rect }) as DOMRect
  document.body.append(el)
  return el
}

const motion = (reduce: boolean) =>
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: reduce && query === '(prefers-reduced-motion: reduce)',
  }))

describe('estrela de conclusão', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    motion(false)
  })
  afterEach(() => {
    vi.useRealTimers()
    document.body.replaceChildren()
  })

  it('sai do centro do botão, sem ser anunciada, e some sozinha', () => {
    celebrate(box({ left: 100, top: 40, width: 24, height: 24 }))
    const star = stars()[0] as SVGElement
    expect(star.style.left).toBe('112px')
    expect(star.style.top).toBe('52px')
    expect(star).toHaveAttribute('aria-hidden', 'true')
    vi.runAllTimers()
    expect(stars()).toHaveLength(0)
  })

  it('caixa escondida: sai do desenho ao lado', () => {
    const hidden = box({ width: 1, height: 1 })
    box({ left: 10, top: 20, width: 24, height: 24 })
    celebrate(hidden)
    expect((stars()[0] as SVGElement).style.left).toBe('22px')
  })

  it('não aparece para quem reduz movimento', () => {
    motion(true)
    celebrate(box({ width: 24, height: 24 }))
    expect(stars()).toHaveLength(0)
  })
})
