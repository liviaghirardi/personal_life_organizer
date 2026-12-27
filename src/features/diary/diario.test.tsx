import { onlineManager } from '@tanstack/react-query'
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from '../../test/renderApp'
import * as inboxApi from '../inbox/api'
import * as itemsApi from '../items/api'
import { lock, setPin } from '../pin/pin'
import type { EditorChange } from '../studies/NotebookEditor'
import * as api from './api'
import type { Entry } from './diary'
import { forgetAllUnsaved, unsavedIds } from './unsaved'

vi.mock('./api')
vi.mock('../items/api')
vi.mock('../inbox/api')
// O editor de verdade (Tiptap) tem teste próprio; aqui basta um campo de texto.
vi.mock('../studies/NotebookEditor', () => ({
  NotebookEditor: ({
    label,
    initialContent,
    onChange,
  }: {
    label: string
    initialContent: { text?: string }
    onChange: (c: EditorChange) => void
  }) => (
    <textarea
      aria-label={label}
      defaultValue={initialContent.text}
      onChange={(e) =>
        onChange({ content: { type: 'doc', text: e.target.value }, text: e.target.value })
      }
    />
  ),
}))
const mocked = vi.mocked(api)

const TODAY = '2026-12-27'

function entry(over: Partial<Entry> = {}): Entry {
  return {
    id: 'e1',
    entry_date: '2026-12-14',
    title: 'Planejei o ano',
    content_text: 'Foi bom ver tudo num lugar só.',
    content: { type: 'doc', content: [] },
    is_important: false,
    tags: [],
    created_at: '2026-12-14T15:00:00Z',
    ...over,
  }
}

const e1 = entry()
const e2 = entry({
  id: 'e2',
  entry_date: '2026-12-10',
  title: '',
  content_text: 'Dia de praia.',
  is_important: true,
  tags: ['viagem'],
})

beforeEach(() => {
  vi.resetAllMocks()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(`${TODAY}T15:00:00`))
  localStorage.clear()
  forgetAllUnsaved()
  vi.mocked(inboxApi).fetchInbox.mockResolvedValue([])
  vi.mocked(itemsApi).fetchItems.mockResolvedValue([])
  mocked.fetchEntries.mockResolvedValue([e1, e2])
  mocked.fetchMonth.mockResolvedValue([e1, e2])
  mocked.fetchEntry.mockImplementation(async (id) => (id === 'e2' ? e2 : e1))
  mocked.updateEntry.mockResolvedValue()
})

afterEach(() => {
  act(() => onlineManager.setOnline(true))
  vi.useRealTimers()
})

describe('diário', () => {
  it('com o PIN fechado, não busca nada', async () => {
    await setPin('user-1', '4826')
    lock()
    renderApp('/diario?registro=e1')
    expect(await screen.findByText('Digite seu PIN para abrir.')).toBeInTheDocument()
    expect(mocked.fetchEntries).not.toHaveBeenCalled()
    expect(mocked.fetchEntry).not.toHaveBeenCalled()
  })

  it('lista os registros e abre o escolhido', async () => {
    const user = userEvent.setup()
    const { router } = renderApp('/diario')
    const list = await screen.findByRole('list', { name: 'Seus registros' })
    expect(within(list).getAllByRole('button')).toHaveLength(2)
    expect(within(list).getByRole('img', { name: 'Momento importante' })).toBeInTheDocument()
    await user.click(within(list).getByRole('button', { name: /Planejei o ano/ }))
    expect(router.state.location.search).toBe('?registro=e1')
    expect(
      await screen.findByRole('article', { name: 'Segunda, 14 de dezembro' }),
    ).toBeInTheDocument()
  })

  it('cria um registro para hoje, mesmo que já exista outro no dia', async () => {
    const user = userEvent.setup()
    mocked.fetchEntries.mockResolvedValue([entry({ entry_date: TODAY })])
    mocked.createEntry.mockResolvedValue(
      entry({ id: 'novo', entry_date: TODAY, title: '', content_text: '' }),
    )
    renderApp('/diario')
    await user.click(await screen.findByRole('button', { name: 'Novo registro' }))
    expect(mocked.createEntry.mock.calls[0]![0]).toBe(TODAY)
    // Um convite vira título e some.
    await user.click(await screen.findByRole('button', { name: 'O que quero lembrar' }))
    expect(screen.getByLabelText('Título do registro')).toHaveValue('O que quero lembrar')
    expect(screen.queryByRole('group', { name: 'Ideias para começar' })).not.toBeInTheDocument()
    await waitFor(() =>
      expect(mocked.updateEntry).toHaveBeenCalledWith('novo', { title: 'O que quero lembrar' }),
    )
  })

  it('salva o texto e os marcadores sozinho', async () => {
    renderApp('/diario?registro=e1')
    fireEvent.change(await screen.findByLabelText('Texto de Planejei o ano'), {
      target: { value: 'Mais um dia' },
    })
    fireEvent.change(screen.getByLabelText('Marcadores, separados por vírgula'), {
      target: { value: '#Lune, Estudos, lune' },
    })
    expect(await screen.findByText('Salvo', {}, { timeout: 3000 })).toBeInTheDocument()
    expect(mocked.updateEntry).toHaveBeenCalledTimes(1)
    expect(mocked.updateEntry).toHaveBeenCalledWith('e1', {
      content: { type: 'doc', text: 'Mais um dia' },
      content_text: 'Mais um dia',
      tags: ['lune', 'estudos'],
    })
    // A lista acompanha.
    expect(screen.getByText('#lune #estudos')).toBeInTheDocument()
  })

  it('marca o momento importante na hora', async () => {
    const user = userEvent.setup()
    renderApp('/diario?registro=e1')
    const star = await screen.findByRole('button', { name: 'Momento importante' })
    expect(star).toHaveAttribute('aria-pressed', 'false')
    await user.click(star)
    expect(star).toHaveAttribute('aria-pressed', 'true')
    expect(mocked.updateEntry).toHaveBeenCalledWith('e1', { is_important: true })
  })

  it('busca e filtra os momentos importantes', async () => {
    const user = userEvent.setup()
    renderApp('/diario')
    await screen.findByRole('list', { name: 'Seus registros' })
    mocked.fetchEntries.mockResolvedValue([e2])
    await user.type(screen.getByLabelText('Buscar no diário'), 'praia')
    await waitFor(() =>
      expect(mocked.fetchEntries).toHaveBeenCalledWith({ query: 'praia', important: false }, 0),
    )
    expect((await screen.findByText('praia')).tagName).toBe('MARK')
    mocked.fetchEntries.mockResolvedValue([])
    await user.click(screen.getByRole('button', { name: 'Momentos importantes' }))
    expect(await screen.findByText(/Nada encontrado para "praia"/)).toBeInTheDocument()
    expect(mocked.fetchEntries).toHaveBeenLastCalledWith({ query: 'praia', important: true }, 0)
  })

  it('carrega os mais antigos em partes', async () => {
    const user = userEvent.setup()
    const page = Array.from({ length: 30 }, (_, i) => entry({ id: `p${i}` }))
    mocked.fetchEntries.mockImplementation(async (_f, offset) => (offset === 0 ? page : [e2]))
    renderApp('/diario')
    await user.click(await screen.findByRole('button', { name: 'Ver registros mais antigos' }))
    expect(await screen.findByText('Dia de praia.')).toBeInTheDocument()
    expect(mocked.fetchEntries.mock.lastCall![1]).toBe(30)
    expect(
      screen.queryByRole('button', { name: 'Ver registros mais antigos' }),
    ).not.toBeInTheDocument()
  })

  it('mostra o calendário e escreve num dia passado', async () => {
    const user = userEvent.setup()
    mocked.createEntry.mockResolvedValue(entry({ id: 'novo', entry_date: '2026-12-10' }))
    renderApp('/diario')
    await user.click(await screen.findByRole('button', { name: 'Calendário' }))
    await user.click(
      await screen.findByRole('button', {
        name: '10 de dezembro, 1 registro, momento importante',
      }),
    )
    const day = screen.getByRole('region', { name: 'Registros do dia' })
    expect(within(day).getByText('Dia de praia.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^28 de dezembro/ })).toBeDisabled()
    await user.click(within(day).getByRole('button', { name: 'Escrever neste dia' }))
    expect(mocked.createEntry.mock.calls[0]![0]).toBe('2026-12-10')
    await user.click(screen.getByRole('button', { name: 'Mês anterior' }))
    await waitFor(() => expect(mocked.fetchMonth).toHaveBeenCalledWith('2026-11'))
  })

  it('exclui com confirmação', async () => {
    const user = userEvent.setup()
    mocked.deleteEntry.mockResolvedValue()
    const { router } = renderApp('/diario?registro=e1')
    await user.click(await screen.findByRole('button', { name: 'Excluir registro' }))
    expect(mocked.deleteEntry).not.toHaveBeenCalled()
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Excluir' }))
    await waitFor(() => expect(router.state.location.search).toBe(''))
    expect(mocked.deleteEntry.mock.calls[0]![0]).toBe('e1')
  })

  it('sem conexão, guarda o texto na memória e envia quando ela volta', async () => {
    renderApp('/diario?registro=e1')
    const title = await screen.findByLabelText('Título do registro')
    mocked.updateEntry.mockRejectedValue(new TypeError('Failed to fetch'))
    fireEvent.change(title, { target: { value: 'Sem sinal' } })
    fireEvent.blur(title)
    expect(await screen.findByText(/Ainda não salvo/)).toBeInTheDocument()
    expect(unsavedIds()).toEqual(['e1'])
    // Nada do diário vai para o aparelho.
    expect(JSON.stringify({ ...localStorage })).not.toContain('Sem sinal')

    mocked.updateEntry.mockResolvedValue()
    act(() => onlineManager.setOnline(true))
    expect(await screen.findByText('Salvo')).toBeInTheDocument()
    expect(mocked.updateEntry).toHaveBeenLastCalledWith('e1', { title: 'Sem sinal' })
    expect(unsavedIds()).toEqual([])
  })

  it('se o PIN fechar antes de salvar, o texto volta ao abrir e é enviado', async () => {
    const user = userEvent.setup()
    renderApp('/diario?registro=e1')
    const title = await screen.findByLabelText('Título do registro')
    await act(() => setPin('user-1', '4826'))
    mocked.updateEntry.mockRejectedValue(new Error('x'))
    fireEvent.change(title, { target: { value: 'Quase perdido' } })
    act(() => lock())
    await waitFor(() => expect(unsavedIds()).toEqual(['e1']))
    expect(screen.queryByDisplayValue('Quase perdido')).not.toBeInTheDocument()

    mocked.updateEntry.mockClear()
    mocked.updateEntry.mockResolvedValue()
    await user.type(screen.getByLabelText('PIN'), '4826')
    await user.click(screen.getByRole('button', { name: 'Abrir' }))
    expect(await screen.findByLabelText('Título do registro')).toHaveValue('Quase perdido')
    await waitFor(() =>
      expect(mocked.updateEntry).toHaveBeenCalledWith('e1', { title: 'Quase perdido' }),
    )
  })

  it('avisa quando não carrega', async () => {
    mocked.fetchEntries.mockRejectedValue(new Error('x'))
    renderApp('/diario')
    expect(await screen.findByText('Não deu para carregar o diário agora.')).toBeInTheDocument()
  })
})
