import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { routes } from './routes'

function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  render(<RouterProvider router={router} />)
  return router
}

describe('layout do app', () => {
  beforeEach(() => localStorage.clear())

  it('abre a visão geral na rota inicial', () => {
    renderAt('/')
    expect(screen.getByRole('heading', { level: 1, name: 'Visão geral' })).toBeInTheDocument()
  })

  it('tem rota para os 9 módulos e configurações no menu lateral', () => {
    renderAt('/')
    const sidebar = screen.getByRole('navigation', { name: 'Módulos' })
    expect(sidebar.querySelectorAll('a')).toHaveLength(10)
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
