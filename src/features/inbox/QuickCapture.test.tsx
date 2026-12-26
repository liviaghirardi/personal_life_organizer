import { fireEvent, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { InboxEntry } from '../../lib/db'
import { renderApp } from '../../test/renderApp'
import * as api from './api'
import { inboxKey } from './hooks'

vi.mock('./api')
const mocked = vi.mocked(api)

function entry(content: string): InboxEntry {
  return {
    id: 'e1',
    user_id: 'user-1',
    content,
    area: null,
    rrule: null,
    remind_at: null,
    created_at: '2026-12-20T12:00:00Z',
  }
}

beforeEach(() => {
  vi.resetAllMocks()
  mocked.fetchInbox.mockResolvedValue([])
})

const plus = () => screen.getByRole('button', { name: 'Anotar rapidinho' })
const text = () => screen.getByRole('textbox', { name: 'O que você quer lembrar?' })

describe('captura rápida', () => {
  it('tem o botão + em todas as telas do app', () => {
    renderApp('/financeiro')
    expect(plus()).toBeInTheDocument()
  })

  it('salva em 3 toques: +, escrever, Salvar', async () => {
    mocked.createInboxEntry.mockResolvedValue(entry('Comprar protetor solar'))
    renderApp('/')

    await userEvent.click(plus())
    expect(screen.getByRole('dialog', { name: 'Anotar rapidinho' })).toBeInTheDocument()
    expect(text()).toHaveFocus()
    await userEvent.type(text(), 'Comprar protetor solar')
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }))

    expect(mocked.createInboxEntry).toHaveBeenCalledWith({
      id: expect.any(String),
      content: 'Comprar protetor solar',
      area: null,
      rrule: null,
      remind_at: null,
    })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('status', { name: 'Avisos' })).toHaveTextContent(
      'Anotado na caixa de entrada.',
    )
    expect(plus()).toHaveFocus()
  })

  it('Enter salva e Shift+Enter quebra a linha', async () => {
    mocked.createInboxEntry.mockResolvedValue(entry('x'))
    renderApp('/')
    await userEvent.click(plus())
    await userEvent.type(text(), 'Linha 1{Shift>}{Enter}{/Shift}Linha 2{Enter}')
    expect(mocked.createInboxEntry).toHaveBeenCalledWith(
      expect.objectContaining({ content: 'Linha 1\nLinha 2' }),
    )
  })

  it('abre com a tecla N e com Ctrl+K', async () => {
    renderApp('/')
    fireEvent.keyDown(document.body, { key: 'n' })
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    fireEvent.keyDown(document.body, { key: 'k', ctrlKey: true })
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('a tecla N não abre enquanto se digita em outro campo', () => {
    renderApp('/')
    const input = document.createElement('input')
    document.body.appendChild(input)
    fireEvent.keyDown(input, { key: 'n' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    input.remove()
  })

  it('não salva texto vazio e explica por quê', async () => {
    renderApp('/')
    await userEvent.click(plus())
    await userEvent.type(text(), '   ')
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }))
    expect(mocked.createInboxEntry).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent('Escreva alguma coisa para anotar.')
  })

  it('salva área, lembrete e repetição', async () => {
    mocked.createInboxEntry.mockResolvedValue(entry('x'))
    renderApp('/')
    await userEvent.click(plus())
    await userEvent.type(text(), 'Revisar crase')

    await userEvent.click(screen.getByRole('button', { name: 'Área' }))
    await userEvent.click(screen.getByRole('radio', { name: 'Estudos' }))

    await userEvent.click(screen.getByRole('button', { name: 'Lembrete' }))
    fireEvent.change(screen.getByLabelText('Me lembrar em'), {
      target: { value: '2026-12-22T19:00' },
    })

    await userEvent.click(screen.getByRole('button', { name: 'Repetir' }))
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Repetir' }), 'Todo dia')

    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }))
    expect(mocked.createInboxEntry).toHaveBeenCalledWith({
      id: expect.any(String),
      content: 'Revisar crase',
      area: 'estudos',
      rrule: 'FREQ=DAILY',
      remind_at: new Date('2026-12-22T19:00').toISOString(),
    })
  })

  it('fechar sem salvar guarda o texto; "Descartar" apaga', async () => {
    renderApp('/')
    await userEvent.click(plus())
    await userEvent.type(text(), 'Ideia solta')
    await userEvent.click(screen.getByRole('button', { name: 'Fechar' }))
    await userEvent.click(plus())
    expect(text()).toHaveValue('Ideia solta')

    await userEvent.click(screen.getByRole('button', { name: 'Descartar' }))
    await userEvent.click(plus())
    expect(text()).toHaveValue('')
  })

  it('se der erro, reabre com o texto para não perder nada', async () => {
    mocked.createInboxEntry.mockRejectedValue(new Error('offline'))
    renderApp('/')
    await userEvent.click(plus())
    await userEvent.type(text(), 'Pagar boleto{Enter}')

    expect(await screen.findByRole('alert')).toHaveTextContent('Não deu para salvar agora')
    expect(text()).toHaveValue('Pagar boleto')
  })

  it('a captura aparece na caixa de entrada na hora', async () => {
    let resolve!: (e: InboxEntry) => void
    mocked.createInboxEntry.mockReturnValue(new Promise((r) => (resolve = r)))
    const { queryClient } = renderApp('/')
    queryClient.setQueryData(inboxKey, [])

    await userEvent.click(plus())
    await userEvent.type(text(), 'Ligar para a dentista{Enter}')
    await waitFor(() =>
      expect(queryClient.getQueryData<InboxEntry[]>(inboxKey)?.[0].content).toBe(
        'Ligar para a dentista',
      ),
    )
    resolve(entry('Ligar para a dentista'))
  })
})
