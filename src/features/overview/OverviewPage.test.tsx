import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { InboxEntry, Item } from '../../lib/db'
import { renderApp } from '../../test/renderApp'
import * as inboxApi from '../inbox/api'
import * as itemsApi from '../items/api'
import * as practiceApi from '../practice/api'

vi.mock('../items/api')
vi.mock('../inbox/api')
vi.mock('../practice/api')
const items = vi.mocked(itemsApi)
const inbox = vi.mocked(inboxApi)

// Quarta-feira, 23/12/2026, 10h.
const TODAY = '2026-12-23'

let seq = 0
function item(overrides: Partial<Item> = {}): Item {
  seq++
  return {
    id: `i${seq}`,
    user_id: 'u',
    kind: 'tarefa',
    area: 'geral',
    title: `Item ${seq}`,
    notes: null,
    date: TODAY,
    start_time: null,
    end_time: null,
    rrule: null,
    reminder_minutes: null,
    extra_reminder_minutes: null,
    is_priority: false,
    archived_at: null,
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
    ...overrides,
  }
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 23, 10, 0))
  items.fetchCompletions.mockResolvedValue([])
  inbox.fetchInbox.mockResolvedValue([])
  vi.mocked(practiceApi).fetchPracticeCourses.mockResolvedValue([])
  vi.mocked(practiceApi).fetchPracticeLogs.mockResolvedValue([])
})
afterEach(() => vi.useRealTimers())

const hoje = () => screen.getByRole('region', { name: 'Hoje' })

describe('visão geral', () => {
  it('mostra o cronograma de hoje por horário, com marcador de repetição', async () => {
    items.fetchItems.mockResolvedValue([
      item({ title: 'Faculdade', start_time: '19:00:00', end_time: '22:00:00', area: 'estudos' }),
      item({ title: 'Ônibus', start_time: '07:00:00' }),
      item({ title: 'Beber água', rrule: 'FREQ=DAILY', date: '2026-12-01', area: 'saude' }),
      item({ title: 'Amanhã', date: '2026-12-24' }),
    ])
    renderApp('/')
    await screen.findByRole('region', { name: 'Hoje' })

    const rows = within(hoje()).getAllByRole('listitem')
    expect(rows.map((r) => r.textContent)).toEqual([
      expect.stringContaining('Dia todoBeber água'),
      expect.stringContaining('07:00Ônibus'),
      expect.stringContaining('19:00Faculdade'),
    ])
    expect(rows[0]).toHaveTextContent('Repete:Todo dia')
    expect(rows[2]).toHaveTextContent('Estudos · até 22:00')
    expect(within(hoje()).queryByText('Amanhã')).not.toBeInTheDocument()
  })

  it('fala do dia no tom do LUNÉ', async () => {
    items.fetchItems.mockResolvedValue([
      item({ is_priority: true }),
      item({ start_time: '08:00:00' }),
      item({ start_time: '09:00:00' }),
    ])
    renderApp('/')
    expect(
      await screen.findByText(
        'Vamos organizar seu dia? São 1 prioridade e 2 compromissos, no seu ritmo.',
      ),
    ).toBeInTheDocument()
  })

  it('marca como feito a ocorrência de hoje', async () => {
    items.fetchItems.mockResolvedValue([item({ title: 'Skincare', rrule: 'FREQ=DAILY' })])
    items.completeOccurrence.mockResolvedValue()
    renderApp('/')
    const box = await within(await screen.findByRole('region', { name: 'Hoje' })).findByRole(
      'checkbox',
      { name: 'Skincare: feito' },
    )
    expect(box).not.toBeChecked()
    await userEvent.click(box)
    expect(items.completeOccurrence).toHaveBeenCalledWith('i' + seq, TODAY)
  })

  it('desmarca o que já estava feito', async () => {
    const it1 = item({ title: 'Ler 10 páginas' })
    items.fetchItems.mockResolvedValue([it1])
    items.fetchCompletions.mockResolvedValue([
      {
        id: 'c',
        user_id: 'u',
        item_id: it1.id,
        occurrence_date: TODAY,
        completed_at: '2026-12-23T09:00:00Z',
      },
    ])
    items.uncompleteOccurrence.mockResolvedValue()
    renderApp('/')
    const box = await screen.findByRole('checkbox', { name: 'Ler 10 páginas: feito' })
    expect(box).toBeChecked()
    await userEvent.click(box)
    expect(items.uncompleteOccurrence).toHaveBeenCalledWith(it1.id, TODAY)
  })

  it('mostra até 3 prioridades e não deixa marcar a quarta', async () => {
    items.fetchItems.mockResolvedValue([
      item({ title: 'P1', is_priority: true, start_time: '08:00:00' }),
      item({ title: 'P2', is_priority: true, start_time: '09:00:00' }),
      item({ title: 'P3', is_priority: true, start_time: '10:00:00' }),
      item({ title: 'Outra', start_time: '11:00:00' }),
    ])
    renderApp('/')
    const prioridades = await screen.findByRole('region', { name: 'Prioridades de hoje' })
    expect(within(prioridades).getAllByRole('listitem')).toHaveLength(3)
    expect(within(prioridades).getByText('0 de 3 feitas')).toBeInTheDocument()

    await userEvent.click(within(hoje()).getByRole('button', { name: 'Prioridade: Outra' }))
    expect(items.updateItem).not.toHaveBeenCalled()
    expect(screen.getByRole('status', { name: 'Avisos' })).toHaveTextContent(
      'Já tem 3 prioridades hoje',
    )
  })

  it('a estrela marca um item como prioridade', async () => {
    const it1 = item({ title: 'Revisar crase' })
    items.fetchItems.mockResolvedValue([it1])
    items.updateItem.mockResolvedValue({ ...it1, is_priority: true })
    renderApp('/')
    await userEvent.click(await screen.findByRole('button', { name: 'Prioridade: Revisar crase' }))
    expect(items.updateItem).toHaveBeenCalledWith(it1.id, { is_priority: true })
  })

  it('progresso da semana e resumos clicáveis', async () => {
    items.fetchItems.mockResolvedValue([
      item({ area: 'estudos' }),
      item({ area: 'estudos' }),
      item({ date: null }),
    ])
    inbox.fetchInbox.mockResolvedValue([{ id: 'e' } as InboxEntry, { id: 'f' } as InboxEntry])
    renderApp('/')
    const semana = await screen.findByRole('region', { name: 'Sua semana' })
    expect(within(semana).getByText('0%')).toBeInTheDocument()
    expect(within(semana).getByText('Quarta: 0 de 2 feitos')).toBeInTheDocument()

    expect(await screen.findByRole('link', { name: /Caixa de entrada · 2/ })).toHaveAttribute(
      'href',
      '/caixa-de-entrada',
    )
    expect(screen.getByRole('link', { name: /Tarefas sem dia · 1/ })).toHaveAttribute(
      'href',
      '/agenda',
    )
    const areas = screen.getByRole('region', { name: 'Hoje por área' })
    expect(within(areas).getByRole('link', { name: 'Estudos 2' })).toHaveAttribute(
      'href',
      '/estudos',
    )
  })

  it('dia vazio tem mensagens acolhedoras', async () => {
    items.fetchItems.mockResolvedValue([])
    renderApp('/')
    expect(
      await screen.findByText('Nada marcado para hoje. Um dia mais leve também é bom.'),
    ).toBeInTheDocument()
    expect(
      screen.getByText('Seu dia está livre. Se algo surgir, é só anotar no +.'),
    ).toBeInTheDocument()
    expect(screen.getByText(/Sua semana ainda está em branco/)).toBeInTheDocument()
  })

  it('avisa se não conseguir carregar', async () => {
    items.fetchItems.mockRejectedValueOnce(new Error('offline')).mockResolvedValue([])
    renderApp('/')
    await userEvent.click(await screen.findByRole('button', { name: 'Tentar de novo' }))
    expect(await screen.findByRole('region', { name: 'Hoje' })).toBeInTheDocument()
  })
})
