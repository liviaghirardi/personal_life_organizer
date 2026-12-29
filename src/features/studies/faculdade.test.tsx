import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Grade } from '../../lib/db'
import { renderApp } from '../../test/renderApp'
import * as inboxApi from '../inbox/api'
import * as itemsApi from '../items/api'
import * as api from './api'
import type { CourseSummary, CourseWithGrades } from './api'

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

/** Disciplina como vem na aba Faculdade: com o resumo do caderno. */
function summary(
  overrides: Partial<CourseWithGrades> = {},
  pages = 0,
  lastEdit: string | null = null,
): CourseSummary {
  return {
    ...course(overrides),
    pages: [{ count: pages }],
    last_page: lastEdit ? [{ updated_at: lastEdit }] : [],
  }
}

beforeEach(() => {
  vi.resetAllMocks()
  mocked.fetchDeadlines.mockResolvedValue([])
  mocked.fetchPages.mockResolvedValue([])
  vi.mocked(inboxApi).fetchInbox.mockResolvedValue([])
  vi.mocked(itemsApi).fetchItems.mockResolvedValue([])
  mocked.fetchContests.mockResolvedValue([])
})

describe('aba Faculdade', () => {
  it('é a aba aberta em Estudos e mostra a galeria do caderno', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2027, 2, 10, 9, 0))
    mocked.fetchCourses.mockResolvedValue([
      summary({}, 3, new Date(2027, 2, 9, 20, 0).toISOString()),
      summary({ id: 'd2', name: 'Machine Learning', code: null, color: '#CBD9CD' }, 1),
      summary({ id: 'd3', name: 'Automação Industrial', code: 'AI', status: 'trancada' }),
    ])
    renderApp('/estudos')

    expect(
      await screen.findByRole('tab', { name: 'Faculdade', selected: true }),
    ).toBeInTheDocument()
    const gallery = await screen.findByRole('region', { name: 'Caderno' })
    const ff = within(gallery).getByRole('link', { name: /Frameworks Front-end/ })
    expect(ff).toHaveAttribute('href', '/estudos/disciplinas/d1')
    expect(ff).toHaveAccessibleName(/^Frameworks Front-end.*3 páginas.*Editado ontem$/)
    expect(ff).toHaveTextContent('FF')
    expect(ff).toHaveTextContent('3 páginas')
    expect(ff).toHaveTextContent('Editado ontem')
    // A capa usa a cor escolhida.
    expect(ff.firstElementChild).toHaveStyle({ backgroundColor: '#E9DDF0' })

    const ml = within(gallery).getByRole('link', { name: /Machine Learning/ })
    expect(ml).toHaveTextContent('MA')
    expect(ml).toHaveTextContent('1 página')
    expect(ml).not.toHaveTextContent('Editado')

    const ai = within(gallery).getByRole('link', { name: /Automação Industrial/ })
    expect(ai).toHaveAccessibleName(/^Automação Industrial.*Nenhuma página.*Trancada$/)
    expect(ai).toHaveTextContent('Nenhuma página')
    expect(ai).toHaveTextContent('Trancada')
    expect(within(gallery).getByRole('button', { name: 'Nova disciplina' })).toBeInTheDocument()
    vi.useRealTimers()
  })

  it('mostra as médias do semestre com situação e alerta', async () => {
    mocked.fetchCourses.mockResolvedValue([
      summary({ grades: [grade('g1', 'P1', 2, 8), grade('g2', 'P2', 1, 5)] }),
      summary({
        id: 'd2',
        name: 'Machine Learning',
        code: 'ML',
        grades: [grade('g3', 'P1', 1, 4), grade('g4', 'P2', 1, null)],
      }),
      summary({ id: 'd3', name: 'Automação Industrial', code: 'AI', grades: [] }),
    ])
    renderApp('/estudos')

    const averages = await screen.findByRole('region', { name: 'Médias do semestre' })
    const ff = within(averages).getByRole('link', { name: /Frameworks Front-end/ })
    expect(ff).toHaveAttribute('href', '/estudos/disciplinas/d1')
    // (8×2 + 5) ÷ 3 = 7
    expect(ff).toHaveAccessibleName(/^Frameworks Front-end.*7,0\s*de média final.*Aprovada$/)
    expect(ff).toHaveTextContent('Aprovada')

    const ml = within(averages).getByRole('link', { name: /Machine Learning/ })
    expect(ml).toHaveAccessibleName(
      /^Machine Learning.*4,0\s*de média até agora.*Abaixo da média.*Média abaixo de 6,0$/,
    )
    expect(ml).toHaveTextContent('Abaixo da média')
    expect(ml).toHaveTextContent('Média abaixo de 6,0')

    const ai = within(averages).getByRole('link', { name: /Automação Industrial/ })
    expect(ai).toHaveAccessibleName(/^Automação Industrial.*Sem notas$/)
    expect(ai).toHaveTextContent('—')
    expect(ai).toHaveTextContent('Sem notas')
    expect(ai).not.toHaveTextContent('Média abaixo')
  })

  it('mostra um convite quando ainda não há disciplinas', async () => {
    mocked.fetchCourses.mockResolvedValue([])
    renderApp('/estudos')
    expect(await screen.findByText('Nenhuma disciplina por aqui ainda.')).toBeInTheDocument()
  })

  it('cria uma disciplina, com sigla sugerida, e abre a página dela', async () => {
    mocked.fetchCourses.mockResolvedValue([summary()])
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
    renderApp('/estudos/disciplinas/d1?aba=notas')

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Frameworks Front-end' }),
    ).toBeInTheDocument()
    expect(screen.getByLabelText('Professor(a)')).toHaveValue('Ana Souza')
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
    renderApp('/estudos/disciplinas/d1?aba=notas')
    const media = await screen.findByRole('region', { name: 'Média até agora' })
    expect(media).toHaveTextContent(
      'Sua média está abaixo de 6,0. Tirando 8,0 em média no que falta, você fecha com 6,0.',
    )
  })

  it('lança uma avaliação com peso e confere a nota', async () => {
    mocked.fetchCourse.mockResolvedValue(course({ grades: [grade('g1', 'P1', 1, 7)] }))
    mocked.createGrade.mockResolvedValue(grade('g2', 'Trabalho', 2, null, 1))
    const user = userEvent.setup()
    renderApp('/estudos/disciplinas/d1?aba=notas')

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
    renderApp('/estudos/disciplinas/d1?aba=notas')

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
    renderApp('/estudos/disciplinas/d1?aba=notas')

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
    renderApp('/estudos/disciplinas/d1?aba=notas')

    await user.click(await screen.findByRole('button', { name: 'Excluir P1' }))
    expect(mocked.deleteGrade).toHaveBeenCalledWith('g1')
    expect(await screen.findByText('P1 excluída.')).toBeInTheDocument()
  })

  it('exclui a disciplina depois de confirmar e volta para Estudos', async () => {
    mocked.fetchCourse.mockResolvedValue(course())
    mocked.fetchCourses.mockResolvedValue([])
    mocked.deleteCourse.mockResolvedValue()
    const user = userEvent.setup()
    const { router } = renderApp('/estudos/disciplinas/d1?aba=notas')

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

describe('prazos', () => {
  const ff = { id: 'd1', name: 'Frameworks Front-end', code: 'FF', color: '#E9DDF0' }
  const ml = { id: 'd2', name: 'Machine Learning', code: null, color: '#CBD9CD' }

  function deadline(
    id: string,
    title: string,
    date: string,
    options: Partial<{
      kind: 'prova' | 'trabalho' | 'outro'
      done: boolean
      start_time: string
      course: typeof ff | typeof ml
      reminders: [number | null, number[] | null]
    }> = {},
  ): api.DeadlineWithItem {
    const course = options.course ?? ff
    const [reminder, extra] = options.reminders ?? [4320, [1440]]
    return {
      id,
      user_id: 'u',
      course_id: course.id,
      item_id: `i-${id}`,
      kind: options.kind ?? 'prova',
      created_at: base.created_at,
      items: {
        id: `i-${id}`,
        title,
        date,
        start_time: options.start_time ?? null,
        reminder_minutes: reminder,
        extra_reminder_minutes: extra,
        item_completions: options.done ? [{ occurrence_date: date }] : [],
      },
      courses: course,
    }
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2027, 2, 8, 10, 0))
  })
  afterEach(() => vi.useRealTimers())

  it('a aba Faculdade mostra os próximos prazos com quanto falta', async () => {
    mocked.fetchCourses.mockResolvedValue([summary()])
    mocked.fetchDeadlines.mockResolvedValue([
      deadline('p2', 'P2 · FF', '2027-04-20'),
      deadline('feito', 'Lista · FF', '2027-03-09', { done: true }),
      deadline('tf', 'Trabalho final · Machine Learning', '2027-03-09', {
        kind: 'trabalho',
        course: ml,
        start_time: '23:59:00',
      }),
      deadline('atrasado', 'Resumo · FF', '2027-03-06', { kind: 'trabalho' }),
    ])
    renderApp('/estudos')

    const section = await screen.findByRole('region', { name: 'Próximos prazos' })
    const rows = within(section).getAllByRole('link')
    expect(rows.map((r) => r.textContent)).toEqual([
      expect.stringContaining('ResumoFrameworks Front-end · 06/03Atrasado há 2 dias'),
      expect.stringContaining('Trabalho finalMachine Learning · 09/03 · 23:59Amanhã'),
      expect.stringContaining('P2Frameworks Front-end · 20/04Faltam 43 dias'),
    ])
    expect(rows[1]).toHaveAttribute('href', '/estudos/disciplinas/d2')
    expect(section).not.toHaveTextContent('Lista')
  })

  it('cria um prazo com os lembretes de 3 dias e 1 dia já marcados', async () => {
    mocked.fetchCourse.mockResolvedValue(course())
    mocked.createDeadline.mockResolvedValue({} as never)
    const user = userEvent.setup()
    renderApp('/estudos/disciplinas/d1?aba=notas')

    await user.click(await screen.findByRole('button', { name: 'Novo prazo' }))
    const dialog = screen.getByRole('dialog', { name: 'Novo prazo' })
    expect(within(dialog).getByRole('checkbox', { name: '3 dias antes' })).toBeChecked()
    expect(within(dialog).getByRole('checkbox', { name: '1 dia antes' })).toBeChecked()
    expect(within(dialog).getByRole('checkbox', { name: 'No dia' })).not.toBeChecked()

    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    expect(within(dialog).getByLabelText('Nome')).toHaveAccessibleDescription(
      'Dê um nome para o prazo, como P1 ou Trabalho final.',
    )
    expect(within(dialog).getByLabelText('Data')).toHaveAccessibleDescription(
      'Escolha a data do prazo.',
    )

    await user.type(within(dialog).getByLabelText('Nome'), 'Trabalho final')
    await user.click(within(dialog).getByRole('radio', { name: 'Trabalho' }))
    await user.type(within(dialog).getByLabelText('Data'), '2027-04-01')
    await user.type(within(dialog).getByLabelText(/Horário/), '23:59')
    await user.click(within(dialog).getByRole('checkbox', { name: 'No dia' }))
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))

    await waitFor(() =>
      expect(mocked.createDeadline).toHaveBeenCalledWith({
        courseId: 'd1',
        title: 'Trabalho final',
        kind: 'trabalho',
        date: '2027-04-01',
        startTime: '23:59',
        notes: null,
        remindDays: [3, 1, 0],
      }),
    )
    expect(await screen.findByText('Prazo na agenda.')).toBeInTheDocument()
  })

  it('na disciplina, lista os prazos com lembretes, marca como feito e exclui', async () => {
    mocked.fetchCourse.mockResolvedValue(course())
    mocked.fetchDeadlines.mockResolvedValue([
      deadline('feito', 'Lista · FF', '2027-03-01', { done: true, reminders: [null, null] }),
      deadline('p1', 'P1 · FF', '2027-03-11'),
    ])
    vi.mocked(itemsApi).completeOccurrence.mockResolvedValue()
    mocked.deleteDeadline.mockResolvedValue()
    const user = userEvent.setup()
    renderApp('/estudos/disciplinas/d1?aba=notas')

    const section = await screen.findByRole('region', { name: 'Prazos' })
    const items = await within(section).findAllByRole('listitem')
    expect(items[0]).toHaveTextContent('P1')
    expect(items[0]).toHaveTextContent('Prova · 11/03 · Lembretes 3 dias e 1 dia antes')
    expect(items[0]).toHaveTextContent('Faltam 3 dias')
    expect(items[1]).toHaveTextContent('Sem lembretes')
    expect(items[1]).toHaveTextContent('Feito')
    expect(within(items[1]).getByRole('checkbox', { name: 'Feito: Lista' })).toBeChecked()
    expect(mocked.fetchDeadlines).toHaveBeenCalledWith('d1')

    await user.click(within(items[0]).getByRole('checkbox', { name: 'Feito: P1' }))
    expect(itemsApi.completeOccurrence).toHaveBeenCalledWith('i-p1', '2027-03-11')

    await user.click(within(items[0]).getByRole('button', { name: 'Excluir P1' }))
    expect(mocked.deleteDeadline).toHaveBeenCalledWith('p1')
    expect(await screen.findByText('P1 saiu da agenda.')).toBeInTheDocument()
  })
})

describe('busca no caderno', () => {
  const result = (over: Partial<api.SearchResult> = {}): api.SearchResult => ({
    id: 'p1',
    course_id: 'd1',
    course_name: 'Frameworks Front-end',
    course_code: 'FF',
    course_color: '#E9DDF0',
    title: 'Aula 12 · Hooks no React',
    tag: 'aula',
    page_date: '2026-12-10',
    updated_at: base.updated_at,
    snippet: 'O ⟦useState⟧ guarda um valor',
    ...over,
  })

  it('busca o texto em todas as páginas e marca o termo achado', async () => {
    mocked.fetchCourses.mockResolvedValue([summary({}, 3)])
    mocked.searchNotebook.mockResolvedValue([result()])
    const user = userEvent.setup()
    renderApp('/estudos')

    const gallery = await screen.findByRole('region', { name: 'Caderno' })
    await user.type(within(gallery).getByLabelText('Buscar no caderno'), 'usestate')

    const results = await within(gallery).findByRole('region', { name: 'Resultados da busca' })
    // Espera a pessoa parar de digitar: a última busca leva a palavra inteira.
    await waitFor(() => expect(mocked.searchNotebook).toHaveBeenLastCalledWith('usestate', null))
    expect(await within(results).findByText('1 página encontrada')).toBeInTheDocument()
    const link = within(results).getByRole('link', { name: /Aula 12 · Hooks no React/ })
    expect(link).toHaveAttribute('href', '/estudos/disciplinas/d1?pagina=p1')
    expect(link).toHaveTextContent('Frameworks Front-end · 10 dez · Aula')
    expect(within(link).getByText('useState', { selector: 'mark' })).toBeInTheDocument()
    // Enquanto busca, a galeria sai da frente.
    expect(within(gallery).queryByRole('button', { name: 'Nova disciplina' })).toBeNull()

    await user.keyboard('{Escape}')
    expect(within(gallery).getByLabelText('Buscar no caderno')).toHaveValue('')
    expect(within(gallery).getByRole('button', { name: 'Nova disciplina' })).toBeInTheDocument()
  })

  it('filtra por etiqueta e explica quando não acha nada', async () => {
    mocked.fetchCourses.mockResolvedValue([summary()])
    mocked.searchNotebook.mockResolvedValue([])
    const user = userEvent.setup()
    renderApp('/estudos')

    const gallery = await screen.findByRole('region', { name: 'Caderno' })
    const filters = within(gallery).getByRole('group', { name: 'Filtrar por etiqueta' })
    await user.click(within(filters).getByRole('button', { name: 'Resumo' }))
    expect(within(filters).getByRole('button', { name: 'Resumo' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(await within(gallery).findByText('Nada encontrado')).toBeInTheDocument()
    expect(mocked.searchNotebook).toHaveBeenLastCalledWith('', 'resumo')
    expect(within(gallery).getByText('Nenhuma página com a etiqueta Resumo ainda.')).toBeVisible()

    await user.type(within(gallery).getByLabelText('Buscar no caderno'), 'props')
    expect(
      await within(gallery).findByText(
        'Nenhuma página com "props" e a etiqueta Resumo. Tente outra palavra ou só o começo dela.',
      ),
    ).toBeVisible()
    await waitFor(() => expect(mocked.searchNotebook).toHaveBeenLastCalledWith('props', 'resumo'))

    await user.click(within(filters).getByRole('button', { name: 'Resumo' }))
    await user.click(within(gallery).getByRole('button', { name: 'Limpar busca' }))
    expect(within(gallery).getByRole('link', { name: /Frameworks Front-end/ })).toBeInTheDocument()
  })
})
