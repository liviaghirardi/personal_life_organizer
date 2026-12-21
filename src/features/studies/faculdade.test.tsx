import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Grade } from '../../lib/db'
import { renderApp } from '../../test/renderApp'
import * as inboxApi from '../inbox/api'
import * as itemsApi from '../items/api'
import * as api from './api'
import type { CourseWithGrades } from './api'

vi.mock('./api')
vi.mock('../items/api')
vi.mock('../inbox/api')
const mocked = vi.mocked(api)

const base = {
  user_id: 'u',
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
}

function grade(
  id: string,
  title: string,
  weight: number,
  score: number | null,
  position = 0,
): Grade {
  return { ...base, id, course_id: 'd1', title, weight, score, graded_on: null, position }
}

function course(overrides: Partial<CourseWithGrades> = {}): CourseWithGrades {
  return {
    ...base,
    id: 'd1',
    name: 'Frameworks Front-end',
    code: 'FF',
    color: '#E9DDF0',
    teacher: 'Ana Souza',
    schedule: 'Seg e Qua, 19h',
    term: '2027.1',
    status: 'cursando',
    passing_grade: 6,
    position: 0,
    archived_at: null,
    grades: [],
    ...overrides,
  }
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(inboxApi).fetchInbox.mockResolvedValue([])
  vi.mocked(itemsApi).fetchItems.mockResolvedValue([])
  mocked.fetchContests.mockResolvedValue([])
})

describe('aba Faculdade', () => {
  it('é a aba aberta em Estudos e mostra média, situação e alerta', async () => {
    mocked.fetchCourses.mockResolvedValue([
      course({ grades: [grade('g1', 'P1', 2, 8), grade('g2', 'P2', 1, 5)] }),
      course({
        id: 'd2',
        name: 'Machine Learning',
        code: 'ML',
        teacher: null,
        schedule: null,
        grades: [grade('g3', 'P1', 1, 4), grade('g4', 'P2', 1, null)],
      }),
      course({ id: 'd3', name: 'Automação Industrial', code: 'AI', grades: [] }),
    ])
    renderApp('/estudos')

    expect(
      await screen.findByRole('tab', { name: 'Faculdade', selected: true }),
    ).toBeInTheDocument()
    const ff = await screen.findByRole('link', { name: /Frameworks Front-end/ })
    expect(ff).toHaveAttribute('href', '/estudos/disciplinas/d1')
    // (8×2 + 5) ÷ 3 = 7
    expect(ff).toHaveTextContent('7,0 média final')
    expect(ff).toHaveTextContent('Aprovada')
    expect(ff).toHaveTextContent('Ana Souza · Seg e Qua, 19h')

    const ml = screen.getByRole('link', { name: /Machine Learning/ })
    expect(ml).toHaveTextContent('4,0 média até agora')
    expect(ml).toHaveTextContent('Abaixo da média')
    expect(ml).toHaveTextContent('Média abaixo de 6,0')

    const ai = screen.getByRole('link', { name: /Automação Industrial/ })
    expect(ai).toHaveTextContent('Sem notas')
    expect(ai).not.toHaveTextContent('Média abaixo')
  })

  it('mostra um convite quando ainda não há disciplinas', async () => {
    mocked.fetchCourses.mockResolvedValue([])
    renderApp('/estudos')
    expect(await screen.findByText('Nenhuma disciplina por aqui ainda.')).toBeInTheDocument()
  })

  it('cria uma disciplina, com sigla sugerida, e abre a página dela', async () => {
    mocked.fetchCourses.mockResolvedValue([course()])
    mocked.createCourse.mockImplementation(async (v) => course({ ...v, id: 'nova' } as never))
    mocked.fetchCourse.mockResolvedValue(course({ id: 'nova', name: 'Machine Learning' }))
    const user = userEvent.setup()
    const { router } = renderApp('/estudos')

    await user.click(await screen.findByRole('button', { name: 'Nova disciplina' }))
    const dialog = screen.getByRole('dialog', { name: 'Nova disciplina' })
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    expect(within(dialog).getByLabelText('Nome')).toHaveAccessibleDescription(
      'Dê um nome para a disciplina.',
    )

    await user.type(within(dialog).getByLabelText('Nome'), 'Machine Learning')
    expect(within(dialog).getByLabelText(/Sigla/)).toHaveValue('ML')
    await user.click(within(dialog).getByRole('radio', { name: 'Sálvia' }))
    await user.type(within(dialog).getByLabelText(/Professor/), 'Rui')
    await user.clear(within(dialog).getByLabelText('Média para aprovação'))
    await user.type(within(dialog).getByLabelText('Média para aprovação'), '7,5')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/estudos/disciplinas/nova'))
    expect(mocked.createCourse).toHaveBeenCalledWith({
      name: 'Machine Learning',
      code: 'ML',
      color: '#CBD9CD',
      teacher: 'Rui',
      schedule: null,
      term: null,
      status: 'cursando',
      passing_grade: 7.5,
      position: 1,
    })
  })

  it('avisa quando já existe uma disciplina com o mesmo nome', async () => {
    mocked.fetchCourses.mockResolvedValue([])
    mocked.createCourse.mockRejectedValue({ code: '23505' })
    const user = userEvent.setup()
    renderApp('/estudos')

    await user.click(await screen.findByRole('button', { name: 'Nova disciplina' }))
    const dialog = screen.getByRole('dialog', { name: 'Nova disciplina' })
    await user.type(within(dialog).getByLabelText('Nome'), 'Cálculo')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    expect(
      await within(dialog).findByText('Você já tem uma disciplina com esse nome.'),
    ).toBeVisible()
  })
})

describe('página da disciplina', () => {
  it('mostra propriedades, média parcial e quanto falta', async () => {
    mocked.fetchCourse.mockResolvedValue(
      course({ grades: [grade('g1', 'P1', 1, 7), grade('g2', 'P2', 1, null, 1)] }),
    )
    renderApp('/estudos/disciplinas/d1')

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Frameworks Front-end' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Ana Souza')).toBeInTheDocument()
    const media = screen.getByRole('region', { name: 'Média até agora' })
    expect(media).toHaveTextContent('7,0')
    expect(media).toHaveTextContent('No caminho')
    expect(media).toHaveTextContent('Para fechar com 6,0, basta tirar 5,0 em média no que falta.')
    expect(screen.getByLabelText('Nota de P2')).toHaveValue('')
  })

  it('alerta com o que fazer quando a média está abaixo do mínimo', async () => {
    mocked.fetchCourse.mockResolvedValue(
      course({ grades: [grade('g1', 'P1', 1, 4), grade('g2', 'P2', 1, null, 1)] }),
    )
    renderApp('/estudos/disciplinas/d1')
    const media = await screen.findByRole('region', { name: 'Média até agora' })
    expect(media).toHaveTextContent(
      'Sua média está abaixo de 6,0. Tirando 8,0 em média no que falta, você fecha com 6,0.',
    )
  })

  it('lança uma avaliação com peso e confere a nota', async () => {
    mocked.fetchCourse.mockResolvedValue(course({ grades: [grade('g1', 'P1', 1, 7)] }))
    mocked.createGrade.mockResolvedValue(grade('g2', 'Trabalho', 2, null, 1))
    const user = userEvent.setup()
    renderApp('/estudos/disciplinas/d1')

    const form = await screen.findByRole('form', { name: 'Nova avaliação' })
    await user.click(within(form).getByRole('button', { name: 'Adicionar' }))
    expect(within(form).getByRole('alert')).toHaveTextContent('Dê um nome para a avaliação')

    await user.type(within(form).getByLabelText('Nova avaliação'), 'Trabalho')
    await user.type(within(form).getByLabelText('Nota'), '12')
    await user.click(within(form).getByRole('button', { name: 'Adicionar' }))
    expect(within(form).getByRole('alert')).toHaveTextContent('Use uma nota de 0 a 10.')

    await user.clear(within(form).getByLabelText('Nota'))
    await user.clear(within(form).getByLabelText('Peso'))
    await user.type(within(form).getByLabelText('Peso'), '2')
    await user.click(within(form).getByRole('button', { name: 'Adicionar' }))

    await waitFor(() =>
      expect(mocked.createGrade).toHaveBeenCalledWith({
        course_id: 'd1',
        title: 'Trabalho',
        weight: 2,
        score: null,
        position: 1,
      }),
    )
    expect(within(form).getByLabelText('Nova avaliação')).toHaveValue('')
  })

  it('editar a nota atualiza a média na hora e salva', async () => {
    const before = course({ grades: [grade('g1', 'P1', 1, 7), grade('g2', 'P2', 1, null, 1)] })
    mocked.fetchCourse.mockResolvedValueOnce(before)
    let resolveUpdate: () => void = () => {}
    mocked.updateGrade.mockImplementation(
      () => new Promise<void>((resolve) => (resolveUpdate = resolve)),
    )
    const user = userEvent.setup()
    renderApp('/estudos/disciplinas/d1')

    const p2 = await screen.findByLabelText('Nota de P2')
    await user.type(p2, '4,5')
    await user.tab()

    expect(mocked.updateGrade).toHaveBeenCalledWith('g2', { score: 4.5 })
    // (7 + 4,5) ÷ 2 = 5,75, antes mesmo de o banco responder.
    const media = screen.getByRole('region', { name: 'Média final' })
    expect(media).toHaveTextContent('5,75')
    expect(media).toHaveTextContent('Abaixo da média final')
    expect(media).toHaveTextContent('A média final ficou abaixo de 6,0.')
    expect(p2).toHaveValue('4,5')

    mocked.fetchCourse.mockResolvedValue(
      course({ grades: [grade('g1', 'P1', 1, 7), grade('g2', 'P2', 1, 4.5, 1)] }),
    )
    resolveUpdate()
  })

  it('não salva nota inválida e explica o porquê', async () => {
    mocked.fetchCourse.mockResolvedValue(course({ grades: [grade('g1', 'P1', 1, 7)] }))
    const user = userEvent.setup()
    renderApp('/estudos/disciplinas/d1')

    const p1 = await screen.findByLabelText('Nota de P1')
    await user.clear(p1)
    await user.type(p1, 'dez')
    await user.tab()
    expect(p1).toHaveAccessibleDescription('Use uma nota de 0 a 10.')
    expect(p1).toHaveAttribute('aria-invalid', 'true')
    expect(mocked.updateGrade).not.toHaveBeenCalled()
  })

  it('exclui uma avaliação', async () => {
    mocked.fetchCourse.mockResolvedValue(course({ grades: [grade('g1', 'P1', 1, 7)] }))
    mocked.deleteGrade.mockResolvedValue()
    const user = userEvent.setup()
    renderApp('/estudos/disciplinas/d1')

    await user.click(await screen.findByRole('button', { name: 'Excluir P1' }))
    expect(mocked.deleteGrade).toHaveBeenCalledWith('g1')
    expect(await screen.findByText('P1 excluída.')).toBeInTheDocument()
  })

  it('exclui a disciplina depois de confirmar e volta para Estudos', async () => {
    mocked.fetchCourse.mockResolvedValue(course())
    mocked.fetchCourses.mockResolvedValue([])
    mocked.deleteCourse.mockResolvedValue()
    const user = userEvent.setup()
    const { router } = renderApp('/estudos/disciplinas/d1')

    await user.click(await screen.findByRole('button', { name: 'Editar disciplina' }))
    const dialog = screen.getByRole('dialog', { name: 'Editar disciplina' })
    expect(within(dialog).getByLabelText(/Sigla/)).toHaveValue('FF')
    expect(within(dialog).getByLabelText('Média para aprovação')).toHaveValue('6,0')
    await user.click(within(dialog).getByRole('button', { name: 'Excluir' }))
    await user.click(
      within(within(dialog).getByRole('group', { name: 'Confirmar exclusão' })).getByRole(
        'button',
        { name: 'Excluir' },
      ),
    )
    await waitFor(() => expect(router.state.location.pathname).toBe('/estudos'))
    expect(mocked.deleteCourse).toHaveBeenCalledWith('d1')
  })

  it('avisa quando a disciplina não existe', async () => {
    mocked.fetchCourse.mockResolvedValue(null)
    renderApp('/estudos/disciplinas/x')
    expect(await screen.findByText('Disciplina não encontrada')).toBeInTheDocument()
  })
})
