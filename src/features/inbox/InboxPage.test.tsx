import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { InboxEntry, Item } from '../../lib/db'
import { renderApp } from '../../test/renderApp'
import * as api from './api'

vi.mock('./api')
const mocked = vi.mocked(api)

function entry(overrides: Partial<InboxEntry> = {}): InboxEntry {
  return {
    id: 'e1',
    user_id: 'u',
    content: 'Revisar crase',
    area: null,
    rrule: null,
    remind_at: null,
    created_at: new Date().toISOString(),
    ...overrides,
  }
}

beforeEach(() => vi.resetAllMocks())

const card = (text: string) => screen.getByText(text).closest('li')!

describe('caixa de entrada', () => {
  it('mostra um estado vazio acolhedor', async () => {
    mocked.fetchInbox.mockResolvedValue([])
    renderApp('/caixa-de-entrada')
    expect(await screen.findByText('Tudo organizado por aqui')).toBeInTheDocument()
  })

  it('lista as capturas com área, lembrete e repetição', async () => {
    mocked.fetchInbox.mockResolvedValue([
      entry({ area: 'estudos', rrule: 'FREQ=DAILY', remind_at: '2026-12-22T22:00:00Z' }),
    ])
    renderApp('/caixa-de-entrada')
    const c = within((await screen.findByText('Revisar crase')).closest('li')!)
    expect(c.getByText('Estudos')).toBeInTheDocument()
    expect(c.getByText('Todo dia')).toBeInTheDocument()
    expect(c.getByText(/^Anotado hoje às/)).toBeInTheDocument()
  })

  it('mostra o contador no menu', async () => {
    mocked.fetchInbox.mockResolvedValue([entry(), entry({ id: 'e2', content: 'Outra' })])
    renderApp('/')
    const sidebar = screen.getByRole('navigation', { name: 'Módulos' })
    expect(
      await within(sidebar).findByRole('link', {
        name: 'Caixa de entrada, 2 capturas para organizar',
      }),
    ).toBeInTheDocument()
    // Menu lateral (computador) e topo (celular).
    expect(
      screen.getAllByRole('link', { name: 'Caixa de entrada, 2 capturas para organizar' }),
    ).toHaveLength(2)
  })

  it('exclui uma captura depois de confirmar', async () => {
    mocked.fetchInbox.mockResolvedValueOnce([entry()]).mockResolvedValue([])
    mocked.deleteInboxEntry.mockResolvedValue()
    renderApp('/caixa-de-entrada')
    await screen.findByText('Revisar crase')

    await userEvent.click(screen.getByRole('button', { name: 'Excluir "Revisar crase"' }))
    await userEvent.click(within(card('Revisar crase')).getByRole('button', { name: 'Manter' }))
    expect(mocked.deleteInboxEntry).not.toHaveBeenCalled()

    await userEvent.click(screen.getByRole('button', { name: 'Excluir "Revisar crase"' }))
    await userEvent.click(within(card('Revisar crase')).getByRole('button', { name: 'Excluir' }))
    expect(mocked.deleteInboxEntry).toHaveBeenCalledWith('e1')
    expect(await screen.findByText('Tudo organizado por aqui')).toBeInTheDocument()
    expect(screen.getByRole('status', { name: 'Avisos' })).toHaveTextContent('Captura excluída.')
  })

  it('transforma uma captura em tarefa', async () => {
    mocked.fetchInbox.mockResolvedValueOnce([entry({ area: 'estudos' })]).mockResolvedValue([])
    mocked.organizeInboxEntry.mockResolvedValue({} as Item)
    renderApp('/caixa-de-entrada')
    await screen.findByText('Revisar crase')

    await userEvent.click(screen.getByRole('button', { name: 'Organizar' }))
    const form = screen.getByRole('form', { name: 'Organizar captura' })
    expect(within(form).getByLabelText('Nome')).toHaveValue('Revisar crase')
    expect(within(form).getByLabelText('Área')).toHaveValue('estudos')
    await userEvent.click(within(form).getByRole('button', { name: 'Transformar em tarefa' }))

    expect(mocked.organizeInboxEntry).toHaveBeenCalledWith('e1', {
      kind: 'tarefa',
      title: 'Revisar crase',
      area: 'estudos',
      notes: null,
      date: null,
      startTime: null,
      endTime: null,
      rrule: null,
      reminderMinutes: null,
    })
    expect(await screen.findByText('Tudo organizado por aqui')).toBeInTheDocument()
    expect(screen.getByRole('status', { name: 'Avisos' })).toHaveTextContent(
      'Virou tarefa em Estudos.',
    )
  })

  it('evento pede o dia, com mensagem clara, antes de salvar', async () => {
    mocked.fetchInbox.mockResolvedValue([entry({ content: 'Aula de inglês' })])
    renderApp('/caixa-de-entrada')
    await userEvent.click(await screen.findByRole('button', { name: 'Organizar' }))
    const form = screen.getByRole('form', { name: 'Organizar captura' })

    await userEvent.click(within(form).getByRole('radio', { name: 'Evento' }))
    await userEvent.click(within(form).getByRole('button', { name: 'Transformar em evento' }))
    expect(mocked.organizeInboxEntry).not.toHaveBeenCalled()
    const day = within(form).getByLabelText('Dia')
    expect(day).toHaveAccessibleDescription('Escolha o dia do evento.')
    expect(day).toHaveFocus()

    await userEvent.type(day, '2026-12-22')
    await userEvent.type(within(form).getByLabelText(/^Início/), '19:00')
    await userEvent.type(within(form).getByLabelText(/^Fim/), '20:30')
    mocked.organizeInboxEntry.mockResolvedValue({} as Item)
    await userEvent.click(within(form).getByRole('button', { name: 'Transformar em evento' }))
    expect(mocked.organizeInboxEntry).toHaveBeenCalledWith(
      'e1',
      expect.objectContaining({
        kind: 'evento',
        date: '2026-12-22',
        startTime: '19:00',
        endTime: '20:30',
      }),
    )
  })

  it('captura com lembrete vira lembrete que avisa na hora', async () => {
    const at = new Date(2026, 11, 22, 19, 0)
    mocked.fetchInbox.mockResolvedValue([entry({ remind_at: at.toISOString() })])
    mocked.organizeInboxEntry.mockResolvedValue({} as Item)
    renderApp('/caixa-de-entrada')
    await userEvent.click(await screen.findByRole('button', { name: 'Organizar' }))
    await userEvent.click(screen.getByRole('button', { name: 'Transformar em lembrete' }))
    expect(mocked.organizeInboxEntry).toHaveBeenCalledWith(
      'e1',
      expect.objectContaining({
        kind: 'lembrete',
        date: '2026-12-22',
        startTime: '19:00',
        reminderMinutes: 0,
      }),
    )
  })

  it('se der erro, o formulário continua aberto com o que foi preenchido', async () => {
    mocked.fetchInbox.mockResolvedValue([entry()])
    mocked.organizeInboxEntry.mockRejectedValue(new Error('offline'))
    renderApp('/caixa-de-entrada')
    await userEvent.click(await screen.findByRole('button', { name: 'Organizar' }))
    const name = screen.getByLabelText('Nome')
    await userEvent.clear(name)
    await userEvent.type(name, 'Revisar crase e regência')
    await userEvent.click(screen.getByRole('button', { name: 'Transformar em tarefa' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Não deu para organizar agora')
    expect(screen.getByLabelText('Nome')).toHaveValue('Revisar crase e regência')
  })

  it('avisa se não conseguir carregar e deixa tentar de novo', async () => {
    mocked.fetchInbox.mockRejectedValueOnce(new Error('offline')).mockResolvedValue([])
    renderApp('/caixa-de-entrada')
    await userEvent.click(await screen.findByRole('button', { name: 'Tentar de novo' }))
    await waitFor(() => expect(screen.getByText('Tudo organizado por aqui')).toBeInTheDocument())
  })
})
