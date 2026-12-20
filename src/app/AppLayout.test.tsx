import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp as renderAt } from '../test/renderApp'

describe('layout do app', () => {
  beforeEach(() => localStorage.clear())

  it('abre a visão geral com a saudação pelo primeiro nome', () => {
    renderAt('/')
    expect(
      screen.getByRole('heading', { level: 1, name: 'Vamos organizar seu dia, Lívia?' }),
    ).toBeInTheDocument()
  })

  it('tem os 9 módulos, a caixa de entrada e configurações no menu lateral', () => {
    renderAt('/')
    const sidebar = screen.getByRole('navigation', { name: 'Módulos' })
    expect(sidebar.querySelectorAll('a')).toHaveLength(11)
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
