import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { SelfReview } from '../../lib/db'
import { renderApp } from '../../test/renderApp'
import * as inboxApi from '../inbox/api'
import * as itemsApi from '../items/api'
import * as api from './api'

vi.mock('./api')
vi.mock('../items/api')
vi.mock('../inbox/api')
const mocked = vi.mocked(api)

const review = (overrides: Partial<SelfReview> = {}): SelfReview => ({
  id: 'r1',
  user_id: 'u',
  month: '2026-11-01',
  went_well: 'Entreguei o projeto no prazo',
  to_improve: 'Pedir ajuda antes',
  goal: 'Apresentar na reunião geral',
  created_at: '',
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

const section = () => screen.findByRole('region', { name: 'Autoavaliação mensal' })
const REMINDER = 'Lembrar na agenda no último dia do mês'

describe('Profissional: autoavaliação mensal', () => {
  it('faz a primeira, com os três campos e o mês atual', async () => {
    const user = userEvent.setup()
    mocked.createSelfReview.mockResolvedValue(review())
    renderApp('/estudos?aba=profissional')
    await user.click(
      await within(await section()).findByRole('button', { name: 'Fazer a primeira' }),
    )
    const dialog = await screen.findByRole('dialog', { name: 'Fazer autoavaliação' })
    expect(within(dialog).getByLabelText('Mês')).toHaveValue('2026-12-01')

    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    expect(within(dialog).getByRole('alert')).toHaveTextContent('pelo menos um dos campos')
    expect(mocked.createSelfReview).not.toHaveBeenCalled()

    await user.type(within(dialog).getByLabelText('No que fui bem'), ' Foco ')
    await user.type(within(dialog).getByLabelText('O que melhorar'), 'Prazos')
    await user.type(within(dialog).getByLabelText('Meta para o próximo mês'), 'Delegar')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    await waitFor(() =>
      expect(mocked.createSelfReview).toHaveBeenCalledWith({
        month: '2026-12-01',
        went_well: 'Foco',
        to_improve: 'Prazos',
        goal: 'Delegar',
      }),
    )
    expect(await screen.findByText('Autoavaliação guardada.')).toBeInTheDocument()
  })

  it('histórico por mês, do mais novo para o mais antigo', async () => {
    mocked.fetchSelfReviews.mockResolvedValue([
      review({ id: 'r0', month: '2026-10-01', to_improve: '', goal: '' }),
      review(),
    ])
    renderApp('/estudos?aba=profissional')
    const rows = await within(await section()).findAllByRole('listitem')
    expect(rows.map((r) => r.querySelector('h3')?.textContent)).toEqual([
      'novembro de 2026',
      'outubro de 2026',
    ])
    expect(within(rows[0]).getByText('Pedir ajuda antes')).toBeInTheDocument()
    expect(within(rows[1]).queryByText('O que melhorar')).not.toBeInTheDocument()
  })

  it('mostra a meta do mês anterior e não oferece meses já feitos', async () => {
    const user = userEvent.setup()
    mocked.fetchSelfReviews.mockResolvedValue([review()])
    renderApp('/estudos?aba=profissional')
    await user.click(
      await within(await section()).findByRole('button', { name: 'Fazer autoavaliação' }),
    )
    const dialog = await screen.findByRole('dialog', { name: 'Fazer autoavaliação' })
    expect(within(dialog).getByText('Apresentar na reunião geral')).toBeInTheDocument()
    expect(
      within(dialog).queryByRole('option', { name: 'novembro de 2026' }),
    ).not.toBeInTheDocument()
  })

  it('edita e exclui com confirmação', async () => {
    const user = userEvent.setup()
    mocked.fetchSelfReviews.mockResolvedValue([review()])
    renderApp('/estudos?aba=profissional')
    const s = await section()
    const edit = { name: 'Editar autoavaliação de novembro de 2026' }
    await user.click(await within(s).findByRole('button', edit))
    const title = { name: 'Autoavaliação de novembro de 2026' }
    const dialog = await screen.findByRole('dialog', title)
    await user.clear(within(dialog).getByLabelText('O que melhorar'))
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    await waitFor(() =>
      expect(mocked.updateSelfReview).toHaveBeenCalledWith('r1', {
        went_well: 'Entreguei o projeto no prazo',
        to_improve: '',
        goal: 'Apresentar na reunião geral',
      }),
    )

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await user.click(within(s).getByRole('button', edit))
    const again = await screen.findByRole('dialog', title)
    await user.click(within(again).getByRole('button', { name: 'Excluir' }))
    const confirm = within(again).getByRole('group', { name: 'Confirmar exclusão' })
    await user.click(within(confirm).getByRole('button', { name: 'Excluir' }))
    await waitFor(() => expect(mocked.deleteSelfReview).toHaveBeenCalledWith('r1'))
  })

  it('liga o lembrete no último dia do mês', async () => {
    const user = userEvent.setup()
    renderApp('/estudos?aba=profissional')
    const box = await within(await section()).findByRole('checkbox', { name: REMINDER })
    expect(box).not.toBeChecked()
    mocked.fetchReviewReminder.mockResolvedValue({ item_id: 'i1' })
    await user.click(box)
    await waitFor(() => expect(mocked.enableReviewReminder).toHaveBeenCalledWith('2026-12-31'))
    await waitFor(() => expect(box).toBeChecked())
  })

  it('desliga o lembrete', async () => {
    const user = userEvent.setup()
    mocked.fetchReviewReminder.mockResolvedValue({ item_id: 'i1' })
    renderApp('/estudos?aba=profissional')
    const box = await within(await section()).findByRole('checkbox', { name: REMINDER })
    expect(box).toBeChecked()
    await user.click(box)
    await waitFor(() => expect(mocked.disableReviewReminder).toHaveBeenCalledWith('i1'))
  })
})
