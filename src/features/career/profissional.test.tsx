import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { CareerFeedback } from '../../lib/db'
import { renderApp } from '../../test/renderApp'
import * as inboxApi from '../inbox/api'
import * as itemsApi from '../items/api'
import * as api from './api'

vi.mock('./api')
vi.mock('../items/api')
vi.mock('../inbox/api')
const mocked = vi.mocked(api)

// Quarta-feira, 23/12/2026.
const TODAY = '2026-12-23'

const fb = (overrides: Partial<CareerFeedback> = {}): CareerFeedback => ({
  id: 'f1',
  user_id: 'u',
  author: 'Gestora',
  content: 'Ótima apresentação na reunião de resultados.',
  received_on: '2026-12-10',
  created_at: '2026-12-10T12:00:00Z',
  updated_at: '',
  ...overrides,
})

beforeEach(() => {
  vi.resetAllMocks()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 23, 10, 0))
  mocked.fetchFeedbacks.mockResolvedValue([])
  mocked.fetchCareerCourses.mockResolvedValue([])
  mocked.fetchSelfReviews.mockResolvedValue([])
  mocked.fetchReviewReminder.mockResolvedValue(null)
  vi.mocked(itemsApi).fetchItems.mockResolvedValue([])
  vi.mocked(itemsApi).fetchCompletions.mockResolvedValue([])
  vi.mocked(inboxApi).fetchInbox.mockResolvedValue([])
})
afterEach(() => vi.useRealTimers())

const section = () => screen.findByRole('region', { name: 'Feedbacks' })

describe('Profissional: feedbacks', () => {
  it('vazio, explica e convida a registrar', async () => {
    renderApp('/estudos?aba=profissional')
    const s = await section()
    expect(await within(s).findByText(/Guarde o que gestores/)).toBeInTheDocument()
    expect(within(s).getByRole('button', { name: 'Registrar o primeiro' })).toBeInTheDocument()
  })

  it('histórico do mais novo para o mais antigo, por mês', async () => {
    mocked.fetchFeedbacks.mockResolvedValue([
      fb({ id: 'a', author: 'Colega', content: 'Documentar melhor', received_on: '2026-11-05' }),
      fb(),
      fb({ id: 'c', author: 'Cliente', content: 'Muito atenciosa', received_on: '2026-12-20' }),
    ])
    renderApp('/estudos?aba=profissional')
    const s = await section()
    const groups = await within(s).findAllByRole('group')
    expect(groups.map((g) => g.querySelector('h3')?.textContent)).toEqual([
      'dezembro de 2026',
      'novembro de 2026',
    ])
    expect(
      within(s)
        .getAllByRole('listitem')
        .map((li) => li.getAttribute('aria-label')),
    ).toEqual(['Cliente, 20/12/2026', 'Gestora, 10/12/2026', 'Colega, 05/11/2026'])
    expect(within(s).getByText('3 registrados')).toBeInTheDocument()
  })

  it('registra com a data de hoje automática', async () => {
    const user = userEvent.setup()
    mocked.fetchFeedbacks.mockResolvedValue([fb()])
    mocked.createFeedback.mockResolvedValue(fb())
    renderApp('/estudos?aba=profissional')
    await user.click(
      await within(await section()).findByRole('button', { name: 'Registrar feedback' }),
    )
    const dialog = await screen.findByRole('dialog', { name: 'Registrar feedback' })
    expect(within(dialog).getByText(/Data: hoje, 23\/12\/2026/)).toBeInTheDocument()

    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    expect(within(dialog).getByText('Quem deu o feedback?')).toBeInTheDocument()
    expect(within(dialog).getByText('Escreva o que foi dito.')).toBeInTheDocument()
    expect(mocked.createFeedback).not.toHaveBeenCalled()

    await user.type(within(dialog).getByLabelText('Quem deu'), ' Tech lead ')
    await user.type(within(dialog).getByLabelText('O que foi dito'), 'Boa revisão de código.')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    await waitFor(() =>
      expect(mocked.createFeedback).toHaveBeenCalledWith({
        author: 'Tech lead',
        content: 'Boa revisão de código.',
        received_on: TODAY,
      }),
    )
    expect(await screen.findByText('Feedback guardado.')).toBeInTheDocument()
  })

  it('pode registrar de outro dia, mas não no futuro', async () => {
    const user = userEvent.setup()
    mocked.createFeedback.mockResolvedValue(fb())
    renderApp('/estudos?aba=profissional')
    await user.click(
      await within(await section()).findByRole('button', { name: 'Registrar o primeiro' }),
    )
    const dialog = await screen.findByRole('dialog', { name: 'Registrar feedback' })
    await user.type(within(dialog).getByLabelText('Quem deu'), 'Gestora')
    await user.type(within(dialog).getByLabelText('O que foi dito'), 'Parabéns')
    await user.click(within(dialog).getByRole('button', { name: 'Foi em outro dia' }))
    const date = within(dialog).getByLabelText('Data')
    await user.clear(date)
    await user.type(date, '2026-12-30')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    expect(within(dialog).getByText('Use hoje ou um dia que já passou.')).toBeInTheDocument()
    await user.clear(date)
    await user.type(date, '2026-12-01')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    await waitFor(() =>
      expect(mocked.createFeedback).toHaveBeenCalledWith(
        expect.objectContaining({ received_on: '2026-12-01' }),
      ),
    )
  })

  it('edita e exclui com confirmação', async () => {
    const user = userEvent.setup()
    mocked.fetchFeedbacks.mockResolvedValue([fb()])
    renderApp('/estudos?aba=profissional')
    const s = await section()
    await user.click(
      await within(s).findByRole('button', { name: 'Editar feedback de Gestora (10/12/2026)' }),
    )
    const dialog = await screen.findByRole('dialog', { name: 'Editar feedback' })
    expect(within(dialog).getByLabelText('Data')).toHaveValue('2026-12-10')
    const content = within(dialog).getByLabelText('O que foi dito')
    await user.clear(content)
    await user.type(content, 'Texto novo')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    await waitFor(() =>
      expect(mocked.updateFeedback).toHaveBeenCalledWith('f1', {
        author: 'Gestora',
        content: 'Texto novo',
        received_on: '2026-12-10',
      }),
    )

    await user.click(within(s).getByRole('button', { name: /Editar feedback de Gestora/ }))
    const again = await screen.findByRole('dialog', { name: 'Editar feedback' })
    await user.click(within(again).getByRole('button', { name: 'Excluir' }))
    const confirm = within(again).getByRole('group', { name: 'Confirmar exclusão' })
    await user.click(within(confirm).getByRole('button', { name: 'Excluir' }))
    await waitFor(() => expect(mocked.deleteFeedback).toHaveBeenCalledWith('f1'))
  })
})
