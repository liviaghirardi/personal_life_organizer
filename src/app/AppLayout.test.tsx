import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp as renderAt } from '../test/renderApp'

describe('layout do app', () => {
  beforeEach(() => localStorage.clear())

  it('abre a visão geral com a saudação pelo primeiro nome', () => {
    renderAt('/')
    // O celular e o computador mostram frases diferentes (a outra fica oculta por CSS).
    const h1 = screen.getByRole('heading', { level: 1 })
    expect(h1).toHaveTextContent('Vamos organizar seu dia, Lívia?')
    expect(h1).toHaveTextContent('Que bom ter você por aqui, Lívia.')
  })

  it('tem os 9 módulos, caixa de entrada, hábitos, revisão semanal, compras e configurações no menu lateral', () => {
    renderAt('/')
    const sidebar = screen.getByRole('navigation', { name: 'Módulos' })
    expect(sidebar.querySelectorAll('a')).toHaveLength(14)
  })

  it('mostra 5 abas na navegação inferior do celular', () => {
    renderAt('/')
    const bottom = screen.getByRole('navigation', { name: 'Navegação' })
    expect(bottom.querySelectorAll('a')).toHaveLength(5)
  })

  it('marca "Mais" como ativo em um módulo fora da barra inferior', () => {
    renderAt('/financeiro')
    const bottom = screen.getByRole('navigation', { name: 'Navegação' })
    expect(bottom.querySelector('[aria-current="page"]')).toHaveTextContent('Mais')
  })

  it('recolhe o menu lateral e lembra a escolha', async () => {
    renderAt('/')
    await userEvent.click(screen.getByRole('button', { name: 'Recolher menu' }))
    expect(screen.getByRole('button', { name: 'Abrir menu' })).toBeInTheDocument()
    expect(localStorage.getItem('lune:sidebar-collapsed')).toBe('1')
  })

  it('mostra a página 404 acolhedora', () => {
    renderAt('/nao-existe')
    expect(
      screen.getByRole('heading', { name: 'Essa página se perdeu no caminho' }),
    ).toBeInTheDocument()
  })
})
