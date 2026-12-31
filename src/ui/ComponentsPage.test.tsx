import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from '../test/renderApp'

describe('componentes base', () => {
  it('a página /ui mostra todos', async () => {
    renderApp('/ui')
    expect(await screen.findByRole('heading', { level: 1, name: 'Componentes' })).toBeVisible()
    const names = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    for (const name of [
      'Button',
      'Input e Select',
      'Checkbox',
      'Badge',
      'Tabs',
      'ProgressBar',
      'Dialog e Toast',
      'Card e EmptyState',
    ])
      expect(names).toContain(name)
  })

  it('abas: setas, Home e End trocam a aba e levam o foco', async () => {
    const user = userEvent.setup()
    renderApp('/ui')
    const list = await screen.findByRole('tablist', { name: 'Período' })
    const tab = (name: string) => within(list).getByRole('tab', { name })
    await user.click(tab('Dia'))
    for (const [key, name] of [
      ['{ArrowRight}', 'Semana'],
      ['{End}', 'Mês'],
      ['{ArrowRight}', 'Dia'],
      ['{ArrowLeft}', 'Mês'],
      ['{Home}', 'Dia'],
    ] as const) {
      await user.keyboard(key)
      expect(tab(name)).toHaveFocus()
      expect(tab(name)).toHaveAttribute('aria-selected', 'true')
      expect(screen.getByRole('tabpanel', { name })).toBeInTheDocument()
    }
  })

  it('o botão não envia o formulário por engano', async () => {
    renderApp('/ui')
    expect(await screen.findByRole('button', { name: 'Secundário' })).toHaveAttribute(
      'type',
      'button',
    )
  })
})
