const SVG = 'http://www.w3.org/2000/svg'
/** A mesma estrela do mural de conquistas. */
const STAR =
  '12 2.5 14.9 8.6 21.5 9.5 16.7 14.2 17.9 20.8 12 17.6 6.1 20.8 7.3 14.2 2.5 9.5 9.1 8.6'

/** Rede de segurança: nenhuma estrela fica na tela se a animação for interrompida. */
const MAX_MS = 1500

export const prefersReducedMotion = () =>
  Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)

/**
 * Solta uma estrela a partir do botão ou da caixa que concluiu algo.
 * Fica fora do React porque a linha concluída costuma sair da lista na hora.
 * É só enfeite: o leitor de tela não a anuncia, e quem reduz movimento não a vê.
 */
export function celebrate(origin: Element) {
  if (prefersReducedMotion()) return
  let box = origin.getBoundingClientRect()
  // Caixa nativa escondida (sr-only): vale o desenho ao lado dela.
  if (box.width <= 1 && origin.nextElementSibling) {
    box = origin.nextElementSibling.getBoundingClientRect()
  }

  const star = document.createElementNS(SVG, 'svg')
  star.setAttribute('viewBox', '0 0 24 24')
  star.setAttribute('aria-hidden', 'true')
  star.setAttribute('class', 'celebration-star')
  star.style.left = `${box.left + box.width / 2}px`
  star.style.top = `${box.top + box.height / 2}px`
  const shape = document.createElementNS(SVG, 'polygon')
  shape.setAttribute('points', STAR)
  star.append(shape)
  document.body.append(star)

  star.addEventListener('animationend', (e) => {
    if (e.animationName === 'star-out') star.remove()
  })
  setTimeout(() => star.remove(), MAX_MS)
}
