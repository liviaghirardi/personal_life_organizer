import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import * as downloads from '../../lib/download'
import { renderApp } from '../../test/renderApp'
import * as careerApi from '../career/api'
import * as inboxApi from '../inbox/api'
import * as itemsApi from '../items/api'
import * as api from './api'
import type { ContestDetail, SubjectWithTopics, TopicReviewInfo, TopicWithReviews } from './api'

vi.mock('./api')
vi.mock('../items/api')
vi.mock('../inbox/api')
vi.mock('../career/api')
const mocked = vi.mocked(api)

const base = {
  user_id: 'u',
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
}

function topic(
  id: string,
  title: string,
  studied_on: string | null = null,
  position = 0,
  topic_reviews: TopicReviewInfo[] = [],
): TopicWithReviews {
  return {
    ...base,
    id,
    subject_id: 's1',
    title,
    notes: null,
    position,
    studied_on,
    topic_reviews,
    study_item_id: null,
    study_item: null,
  }
}

const review = (interval_days: number, date: string, done = false): TopicReviewInfo => ({
  interval_days,
  item_id: `r${interval_days}`,
  items: { date, item_completions: done ? [{ occurrence_date: date }] : [] },
})

function subject(
  id: string,
  name: string,
  topics: TopicWithReviews[],
  position = 0,
): SubjectWithTopics {
  return { ...base, id, contest_id: 'c1', name, weight: null, position, contest_topics: topics }
}

function contest(overrides: Partial<ContestDetail> = {}): ContestDetail {
  return {
    ...base,
    id: 'c1',
    name: 'Prefeitura de Itu',
    organization: 'Prefeitura de Itu',
    role: 'Agente administrativo',
    board: 'Vunesp',
    exam_date: '2027-03-22',
    notice_url: 'https://exemplo.org/edital.pdf',
    notes: null,
    archived_at: null,
    study_minutes: [120, 120, 120, 120, 120, 0, 0],
    topic_minutes: 60,
    contest_days_off: [],
    contest_subjects: [],
    ...overrides,
  }
}

beforeEach(() => {
  vi.resetAllMocks()
  mocked.fetchDeadlines.mockResolvedValue([])
  vi.mocked(careerApi).fetchFeedbacks.mockResolvedValue([])
  vi.mocked(careerApi).fetchCareerCourses.mockResolvedValue([])
  vi.mocked(careerApi).fetchSelfReviews.mockResolvedValue([])
  vi.mocked(careerApi).fetchReviewReminder.mockResolvedValue(null)
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 23, 10, 0))
  vi.mocked(inboxApi).fetchInbox.mockResolvedValue([])
  vi.mocked(itemsApi).fetchItems.mockResolvedValue([])
  mocked.fetchQuestionLogs.mockResolvedValue([])
  mocked.fetchLastAdjustment.mockResolvedValue(null)
  mocked.fetchCourses.mockResolvedValue([])
})
afterEach(() => vi.useRealTimers())

describe('lista de concursos', () => {
  it('mostra contagem regressiva e progresso de cada concurso', async () => {
    mocked.fetchContests.mockResolvedValue([
      contest({
        contest_subjects: [
          subject('s1', 'Português', [
            topic('t1', 'Crase', '2026-12-20'),
            topic('t2', 'Pontuação'),
          ]),
        ],
      }),
      contest({
        id: 'c2',
        name: 'TRT',
        exam_date: null,
        organization: null,
        role: null,
        board: null,
      }),
    ])
    renderApp('/estudos?aba=concursos')

    expect(
      await screen.findByRole('tab', { name: 'Concursos', selected: true }),
    ).toBeInTheDocument()
    const itu = await screen.findByRole('link', { name: /Prefeitura de Itu/ })
    expect(itu).toHaveTextContent('89 dias para a prova')
    expect(
      within(itu).getByRole('progressbar', { name: '1 de 2 tópicos estudados' }),
    ).toHaveAttribute('aria-valuenow', '50')
    expect(itu).toHaveAttribute('href', '/estudos/concursos/c1')
    expect(screen.getByRole('link', { name: /TRT/ })).toHaveTextContent('Sem data da prova')
  })

  it('abas com teclado', async () => {
    mocked.fetchContests.mockResolvedValue([])
    const user = userEvent.setup()
    renderApp('/estudos')
    const tab = await screen.findByRole('tab', { name: 'Faculdade', selected: true })
    tab.focus()
    await user.keyboard('{ArrowLeft}')
    expect(screen.getByRole('tab', { name: 'Profissional' })).toHaveFocus()
    expect(await screen.findByRole('region', { name: 'Feedbacks' })).toBeInTheDocument()
  })

  it('cria um concurso e abre a página dele', async () => {
    mocked.fetchContests.mockResolvedValue([])
    mocked.createContest.mockImplementation(async (v) =>
      contest({ ...v, id: 'novo' } as ContestDetail),
    )
    mocked.fetchContest.mockResolvedValue(contest({ id: 'novo', name: 'TRT 15' }))
    const user = userEvent.setup()
    const { router } = renderApp('/estudos?aba=concursos')

    await user.click(await screen.findByRole('button', { name: 'Novo concurso' }))
    const dialog = screen.getByRole('dialog', { name: 'Novo concurso' })
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    expect(within(dialog).getByLabelText('Nome')).toHaveAccessibleDescription(
      'Dê um nome para o concurso.',
    )
    expect(within(dialog).getByLabelText('Nome')).toHaveFocus()

    await user.type(within(dialog).getByLabelText('Nome'), 'TRT 15')
    await user.type(within(dialog).getByLabelText(/Link do edital/), 'edital.pdf')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    expect(within(dialog).getByLabelText(/Link do edital/)).toHaveAccessibleDescription(
      'Use um link que comece com http:// ou https://.',
    )

    await user.clear(within(dialog).getByLabelText(/Link do edital/))
    await user.type(within(dialog).getByLabelText(/Data da prova/), '2027-05-10')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/estudos/concursos/novo'))
    expect(mocked.createContest).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'TRT 15', exam_date: '2027-05-10', notice_url: null }),
    )
  })
})

describe('página do concurso', () => {
  it('mostra contagem, progresso por matéria e o link do edital', async () => {
    mocked.fetchContest.mockResolvedValue(
      contest({
        contest_subjects: [
          subject('s1', 'Português', [
            topic('t1', 'Crase', '2026-12-20'),
            topic('t2', 'Pontuação'),
          ]),
          subject('s2', 'Informática', [], 1),
        ],
      }),
    )
    renderApp('/estudos/concursos/c1')

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Prefeitura de Itu' }),
    ).toBeVisible()
    expect(screen.getByRole('region', { name: 'Contagem regressiva' })).toHaveTextContent(
      '89 dias para a prova',
    )
    expect(
      screen.getByRole('progressbar', { name: '1 de 2 tópicos estudados' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Português/ })).toHaveTextContent(
      '1 de 2 estudados · 50%',
    )
    expect(screen.getByRole('button', { name: /^Informática/ })).toHaveTextContent('Sem tópicos')
    expect(screen.getByRole('link', { name: /Abrir o edital/ })).toHaveAttribute('target', '_blank')
  })

  it('marca um tópico como estudado hoje', async () => {
    mocked.fetchContest.mockResolvedValue(
      contest({ contest_subjects: [subject('s1', 'Português', [topic('t2', 'Pontuação')])] }),
    )
    mocked.setTopicStudied.mockImplementation(async () => {
      mocked.fetchContest.mockResolvedValue(
        contest({
          contest_subjects: [subject('s1', 'Português', [topic('t2', 'Pontuação', '2026-12-23')])],
        }),
      )
    })
    const user = userEvent.setup()
    renderApp('/estudos/concursos/c1')

    // Com uma matéria só, ela já vem aberta.
    const box = await screen.findByRole('checkbox', { name: 'Pontuação' })
    await user.click(box)
    expect(mocked.setTopicStudied).toHaveBeenCalledWith('t2', '2026-12-23')
    await waitFor(() => expect(box).toBeChecked())
    expect(screen.getByText('estudado em 23/12')).toBeInTheDocument()
    await waitFor(() =>
      expect(screen.getByRole('status', { name: 'Avisos' })).toHaveTextContent(
        'As revisões de 1, 7 e 30 dias já estão na agenda.',
      ),
    )
  })

  it('adiciona matéria e cola os tópicos do edital', async () => {
    mocked.fetchContest.mockResolvedValue(
      contest({ contest_subjects: [subject('s1', 'Português', [topic('t1', 'Crase')])] }),
    )
    mocked.createSubject.mockResolvedValue({ ...subject('s2', 'Informática', []) })
    mocked.createTopics.mockResolvedValue()
    const user = userEvent.setup()
    renderApp('/estudos/concursos/c1')

    await user.type(await screen.findByLabelText('Nova matéria'), 'Informática')
    await user.click(screen.getByRole('button', { name: 'Adicionar' }))
    expect(mocked.createSubject).toHaveBeenCalledWith('c1', 'Informática', 1)

    await user.type(
      screen.getByLabelText('Adicionar tópicos'),
      '1. Crase{Enter}2. Ortografia oficial.{Enter}- Pontuação',
    )
    await user.click(screen.getByRole('button', { name: 'Adicionar tópicos' }))
    // "Crase" já existia: só entram os novos.
    expect(mocked.createTopics).toHaveBeenCalledWith('s1', ['Ortografia oficial', 'Pontuação'], 1)
    expect(await screen.findByRole('status', { name: 'Avisos' })).toHaveTextContent(
      '2 tópicos adicionados.',
    )
  })

  it('avisa quando a matéria já existe', async () => {
    mocked.fetchContest.mockResolvedValue(
      contest({ contest_subjects: [subject('s1', 'Português', [])] }),
    )
    mocked.createSubject.mockRejectedValue({ code: '23505', message: 'duplicate' })
    const user = userEvent.setup()
    renderApp('/estudos/concursos/c1')

    await user.type(await screen.findByLabelText('Nova matéria'), 'português')
    await user.click(screen.getByRole('button', { name: 'Adicionar' }))
    expect(await screen.findByLabelText('Nova matéria')).toHaveAccessibleDescription(
      'Já existe uma matéria com esse nome.',
    )
  })

  it('renomeia e exclui tópicos', async () => {
    mocked.fetchContest.mockResolvedValue(
      contest({ contest_subjects: [subject('s1', 'Português', [topic('t1', 'Crse')])] }),
    )
    mocked.renameTopic.mockResolvedValue()
    mocked.deleteTopic.mockResolvedValue()
    const user = userEvent.setup()
    renderApp('/estudos/concursos/c1')

    await user.click(await screen.findByRole('button', { name: 'Renomear Crse' }))
    const input = screen.getByRole('textbox', { name: 'Nome do tópico' })
    await user.clear(input)
    await user.type(input, 'Crase{Enter}')
    expect(mocked.renameTopic).toHaveBeenCalledWith('t1', 'Crase')

    await user.click(await screen.findByRole('button', { name: /^Excluir Cr/ }))
    await user.click(screen.getByRole('button', { name: 'Confirmar exclusão' }))
    expect(mocked.deleteTopic).toHaveBeenCalledWith('t1')
  })

  it('edita e exclui o concurso', async () => {
    mocked.fetchContest.mockResolvedValue(contest())
    mocked.fetchContests.mockResolvedValue([])
    mocked.deleteContest.mockResolvedValue()
    const user = userEvent.setup()
    const { router } = renderApp('/estudos/concursos/c1')

    await user.click(await screen.findByRole('button', { name: 'Editar concurso' }))
    const dialog = screen.getByRole('dialog', { name: 'Editar concurso' })
    expect(within(dialog).getByLabelText('Nome')).toHaveValue('Prefeitura de Itu')
    await user.click(within(dialog).getByRole('button', { name: 'Excluir' }))
    expect(within(dialog).getByRole('group', { name: 'Confirmar exclusão' })).toHaveTextContent(
      'todas as matérias, tópicos, revisões e questões',
    )
    await user.click(
      within(within(dialog).getByRole('group')).getByRole('button', { name: 'Excluir' }),
    )
    await waitFor(() => expect(router.state.location.pathname).toBe('/estudos'))
    expect(mocked.deleteContest).toHaveBeenCalledWith('c1')
  })

  it('tabela de revisões por tópico, com marcar como feita', async () => {
    const items = vi.mocked(itemsApi)
    items.completeOccurrence.mockResolvedValue()
    mocked.fetchContest.mockResolvedValue(
      contest({
        contest_subjects: [
          subject('s1', 'Português', [
            topic('t1', 'Crase', '2026-12-16', 0, [
              review(1, '2026-12-17', true),
              review(7, '2026-12-23'),
              review(30, '2027-01-15'),
            ]),
            topic('t2', 'Pontuação'),
          ]),
        ],
      }),
    )
    const user = userEvent.setup()
    renderApp('/estudos/concursos/c1')

    const table = within(await screen.findByRole('region', { name: 'Revisões' })).getByRole('table')
    const rows = within(table).getAllByRole('row')
    // Cabeçalho + só os tópicos estudados.
    expect(rows).toHaveLength(2)
    expect(within(rows[1]).getByRole('rowheader')).toHaveTextContent('CrasePortuguês')
    expect(
      within(rows[1]).getByRole('checkbox', { name: 'Crase: revisão de 1 dia, 17/12' }),
    ).toBeChecked()
    const todayReview = within(rows[1]).getByRole('checkbox', {
      name: 'Crase: revisão de 7 dias, hoje',
    })
    expect(todayReview).not.toBeChecked()
    expect(
      within(rows[1]).getByRole('checkbox', { name: 'Crase: revisão de 30 dias, 15/01' }),
    ).toBeInTheDocument()

    await user.click(todayReview)
    expect(items.completeOccurrence).toHaveBeenCalledWith('r7', '2026-12-23')
  })

  it('concurso que não existe', async () => {
    mocked.fetchContest.mockResolvedValue(null)
    renderApp('/estudos/concursos/x')
    expect(await screen.findByRole('heading', { name: 'Concurso não encontrado' })).toBeVisible()
  })
})

describe('questões', () => {
  const qlog = (
    id: string,
    subject_id: string,
    logged_on: string,
    correct: number,
    wrong: number,
  ) => ({
    id,
    user_id: 'u',
    subject_id,
    topic_id: null,
    logged_on,
    correct,
    wrong,
    source: null,
    created_at: '2026-12-20T00:00:00Z',
  })

  beforeEach(() => {
    mocked.fetchContest.mockResolvedValue(
      contest({
        contest_subjects: [subject('s1', 'Português', []), subject('s2', 'Informática', [], 1)],
      }),
    )
  })

  it('mostra a porcentagem por matéria com cor e texto, e o histórico por data', async () => {
    mocked.fetchQuestionLogs.mockResolvedValue([
      qlog('q1', 's1', '2026-12-23', 8, 1),
      qlog('q2', 's2', '2026-12-22', 1, 3),
      qlog('q3', 's1', '2026-12-22', 3, 2),
    ])
    renderApp('/estudos/concursos/c1')

    const section = await screen.findByRole('region', { name: 'Questões' })
    await within(section).findByText('12 de 18 acertadas no total')
    const rows = within(section).getAllByRole('listitem')
    expect(rows[0]).toHaveTextContent('Português79%· No caminho11 acertos · 3 erros')
    expect(rows[1]).toHaveTextContent('Informática25%· Vale reforçar1 acertos · 3 erros')
    expect(mocked.fetchQuestionLogs).toHaveBeenCalledWith(['s1', 's2'])

    const history = within(section).getByRole('table')
    const lines = within(history).getAllByRole('row').slice(1)
    expect(lines.map((r) => r.textContent)).toEqual([
      'Hoje8189%· Muito bem',
      '22/124544%· Vale reforçar',
    ])
  })

  it('acertei, errei e desfazer', async () => {
    mocked.createQuestionLog.mockImplementation(async (v) =>
      qlog('novo', v.subject_id, v.logged_on!, v.correct!, v.wrong!),
    )
    mocked.deleteQuestionLog.mockResolvedValue()
    const user = userEvent.setup()
    renderApp('/estudos/concursos/c1')

    await user.click(
      await screen.findByRole('button', { name: 'Acertei uma questão de Português' }),
    )
    expect(mocked.createQuestionLog).toHaveBeenCalledWith({
      id: expect.any(String),
      subject_id: 's1',
      logged_on: '2026-12-23',
      correct: 1,
      wrong: 0,
    })
    await user.click(screen.getByRole('button', { name: 'Errei uma questão de Informática' }))
    expect(mocked.createQuestionLog).toHaveBeenLastCalledWith({
      id: expect.any(String),
      subject_id: 's2',
      logged_on: '2026-12-23',
      correct: 0,
      wrong: 1,
    })

    await user.click(await screen.findByRole('button', { name: 'Desfazer' }))
    expect(mocked.deleteQuestionLog).toHaveBeenCalledWith('novo')
  })

  it('registra um bloco de questões, com validação', async () => {
    mocked.createQuestionLog.mockImplementation(async (v) =>
      qlog('bloco', v.subject_id, v.logged_on!, v.correct!, v.wrong!),
    )
    const user = userEvent.setup()
    renderApp('/estudos/concursos/c1')

    await user.click(await screen.findByRole('button', { name: 'Registrar várias de uma vez' }))
    const form = screen.getByRole('form', { name: 'Registrar várias questões' })
    await user.click(within(form).getByRole('button', { name: 'Registrar' }))
    expect(within(form).getByRole('alert')).toHaveTextContent('Informe pelo menos uma questão')

    await user.selectOptions(within(form).getByLabelText('Matéria'), 's2')
    await user.type(within(form).getByLabelText('Acertos'), '8')
    await user.type(within(form).getByLabelText('Erros'), '2')
    await user.type(within(form).getByLabelText(/De onde/), 'Simulado Vunesp')
    await user.click(within(form).getByRole('button', { name: 'Registrar' }))

    expect(mocked.createQuestionLog).toHaveBeenCalledWith({
      id: expect.any(String),
      subject_id: 's2',
      logged_on: '2026-12-23',
      correct: 8,
      wrong: 2,
      source: 'Simulado Vunesp',
    })
    await waitFor(() =>
      expect(screen.getByRole('status', { name: 'Avisos' })).toHaveTextContent(
        '10 questões registradas.',
      ),
    )
  })
})

describe('cronograma', () => {
  const withTopics = () =>
    contest({
      contest_subjects: [
        subject('s1', 'Português', [
          {
            ...topic('t1', 'Crase'),
            study_item_id: 'e1',
            study_item: { date: '2026-12-28', item_completions: [] },
          },
          topic('t2', 'Pontuação', null, 1),
        ]),
      ],
    })

  it('mostra o plano e o dia planejado de cada tópico', async () => {
    mocked.fetchContest.mockResolvedValue(withTopics())
    renderApp('/estudos/concursos/c1')

    const section = await screen.findByRole('region', { name: 'Cronograma' })
    expect(section).toHaveTextContent('Seg a Sex · 10 h por semana · 10 tópicos por semana')
    expect(section).toHaveTextContent('1 de 2 tópicos que faltam já têm dia na agenda.')

    // Com uma matéria só, ela já vem aberta.
    expect(screen.getByRole('checkbox', { name: /Crase/ })).toHaveAccessibleName(
      'Crase planejado para 28/12',
    )
  })

  it('exporta o cronograma em planilha', async () => {
    const user = userEvent.setup()
    mocked.fetchContest.mockResolvedValue(withTopics())
    const download = vi.spyOn(downloads, 'downloadFile').mockImplementation(() => {})
    renderApp('/estudos/concursos/c1')
    await user.click(await screen.findByRole('button', { name: 'Exportar cronograma' }))
    expect(download).toHaveBeenCalledWith(
      'cronograma-prefeitura-de-itu-2026-12-23.csv',
      expect.stringContaining('28/12/2026;Segunda;Português;Crase;Estudo;60;A fazer'),
      'text/csv;charset=utf-8',
    )
    expect(await screen.findByRole('status', { name: 'Avisos' })).toHaveTextContent(
      'Cronograma exportado',
    )
    download.mockRestore()
  })

  it('sem tópicos, avisa que não há o que exportar', async () => {
    const user = userEvent.setup()
    mocked.fetchContest.mockResolvedValue(
      contest({ contest_subjects: [subject('s1', 'Português', [])] }),
    )
    const download = vi.spyOn(downloads, 'downloadFile').mockImplementation(() => {})
    renderApp('/estudos/concursos/c1')
    await user.click(await screen.findByRole('button', { name: 'Exportar cronograma' }))
    expect(await screen.findByRole('status', { name: 'Avisos' })).toHaveTextContent(
      'Ainda não há tópicos para exportar',
    )
    expect(download).not.toHaveBeenCalled()
    download.mockRestore()
  })

  it('salva as horas de cada dia e o tempo por tópico', async () => {
    mocked.fetchContest.mockResolvedValue(withTopics())
    mocked.updateContest.mockResolvedValue()
    const user = userEvent.setup()
    renderApp('/estudos/concursos/c1')

    await user.click(await screen.findByRole('button', { name: 'Plano de estudo' }))
    const dialog = screen.getByRole('dialog', { name: 'Plano de estudo' })
    await user.selectOptions(within(dialog).getByLabelText('Sábado'), '240')
    await user.selectOptions(within(dialog).getByLabelText('Tempo para estudar um tópico'), '120')
    expect(dialog).toHaveTextContent('Seg a Sáb · 14 h por semana · 7 tópicos por semana')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar plano' }))

    expect(mocked.updateContest).toHaveBeenCalledWith('c1', {
      study_minutes: [120, 120, 120, 120, 120, 240, 0],
      topic_minutes: 120,
    })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('empurra com prévia antes de aplicar', async () => {
    mocked.fetchContest.mockResolvedValue(withTopics())
    const preview = {
      applied: false,
      adjustment_id: null,
      changes: [
        {
          item_id: 'e1',
          topic_id: 't1',
          title: 'Estudar Crase',
          kind: 'estudo' as const,
          from: '2026-12-28',
          to: '2026-12-30',
        },
      ],
      unplaced: [],
    }
    mocked.adjustSchedule.mockImplementation(async (_id, _mode, _opts, apply) =>
      apply ? { ...preview, applied: true, adjustment_id: 'a1' } : preview,
    )
    const user = userEvent.setup()
    renderApp('/estudos/concursos/c1')

    await user.click(await screen.findByRole('button', { name: 'Reajustar cronograma' }))
    const dialog = screen.getByRole('dialog', { name: 'Reajustar cronograma' })
    expect(within(dialog).getByRole('radio', { name: /Empurrar/ })).toBeChecked()
    await user.clear(within(dialog).getByLabelText('Quantos dias'))
    await user.type(within(dialog).getByLabelText('Quantos dias'), '2')
    await user.click(within(dialog).getByRole('button', { name: 'Ver prévia' }))

    expect(mocked.adjustSchedule).toHaveBeenCalledWith(
      'c1',
      'empurrar',
      { from: '2026-12-23', days: 2 },
      false,
    )
    const box = await within(dialog).findByRole('region', { name: 'Prévia do reajuste' })
    expect(box).toHaveTextContent('1 item vai mudar')
    expect(box).toHaveTextContent('qua, 30/12Estudar Crase')
    expect(box).toHaveTextContent('antes seg, 28/12')

    await user.click(within(dialog).getByRole('button', { name: 'Aplicar' }))
    expect(mocked.adjustSchedule).toHaveBeenLastCalledWith(
      'c1',
      'empurrar',
      { from: '2026-12-23', days: 2 },
      true,
    )
    expect(await screen.findByRole('status', { name: 'Avisos' })).toHaveTextContent(
      '1 item mudou de dia',
    )
  })

  it('mudar o formulário apaga a prévia; pular pede pelo menos um dia', async () => {
    mocked.fetchContest.mockResolvedValue(withTopics())
    mocked.adjustSchedule.mockResolvedValue({
      applied: false,
      adjustment_id: null,
      changes: [],
      unplaced: ['Regência'],
    })
    const user = userEvent.setup()
    renderApp('/estudos/concursos/c1')

    await user.click(await screen.findByRole('button', { name: 'Reajustar cronograma' }))
    const dialog = screen.getByRole('dialog', { name: 'Reajustar cronograma' })
    await user.click(within(dialog).getByRole('radio', { name: /Redistribuir/ }))
    expect(dialog).toHaveTextContent('Até dom, 21/03, véspera da prova (22/03/2027).')
    await user.click(within(dialog).getByRole('button', { name: 'Ver prévia' }))
    const box = await within(dialog).findByRole('region', { name: 'Prévia do reajuste' })
    expect(box).toHaveTextContent('Nada muda')
    expect(box).toHaveTextContent('Não coube até a prova: Regência')
    expect(within(dialog).getByRole('button', { name: 'Aplicar' })).toBeDisabled()

    await user.click(within(dialog).getByRole('radio', { name: /Pular dias/ }))
    expect(within(dialog).queryByRole('region', { name: 'Prévia do reajuste' })).toBeNull()
    await user.click(within(dialog).getByRole('button', { name: 'Ver prévia' }))
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Adicione pelo menos um dia.')

    await user.click(within(dialog).getByRole('button', { name: 'Adicionar dia' }))
    await user.click(within(dialog).getByRole('button', { name: 'Adicionar dia' }))
    const days = within(dialog).getByRole('list', { name: 'Dias para pular' })
    expect(days).toHaveTextContent('qui, 24/12')
    expect(days).toHaveTextContent('sex, 25/12')
    await user.click(within(dialog).getByRole('button', { name: 'Ver prévia' }))
    expect(mocked.adjustSchedule).toHaveBeenLastCalledWith(
      'c1',
      'pular',
      { dates: ['2026-12-24', '2026-12-25'] },
      false,
    )
  })

  it('desfaz o último reajuste', async () => {
    mocked.fetchContest.mockResolvedValue(withTopics())
    mocked.fetchLastAdjustment.mockResolvedValue({
      id: 'a1',
      seq: 3,
      user_id: 'u',
      contest_id: 'c1',
      mode: 'pular',
      params: {},
      changes: [],
      created_at: '2026-12-23T12:00:00Z',
      undone_at: null,
    })
    mocked.undoAdjustment.mockImplementation(async () => {
      mocked.fetchLastAdjustment.mockResolvedValue(null)
      return 2
    })
    const user = userEvent.setup()
    renderApp('/estudos/concursos/c1')

    const undo = await screen.findByRole('button', { name: 'Desfazer último reajuste' })
    expect(screen.getByRole('region', { name: 'Cronograma' })).toHaveTextContent(
      'Último reajuste: Pular dias, qua, 23/12.',
    )
    await user.click(undo)
    expect(mocked.undoAdjustment).toHaveBeenCalledWith('a1')
    expect(await screen.findByRole('status', { name: 'Avisos' })).toHaveTextContent(
      'Reajuste desfeito',
    )
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: /Desfazer último reajuste/ })).toBeNull(),
    )
  })
})

describe('página do cronograma', () => {
  // Hoje é quarta, 23/12/2026; a semana começa na segunda, 21.
  const planned = (id: string, title: string, date: string, subject_id = 's1') => ({
    ...topic(id, title),
    subject_id,
    study_item_id: `i-${id}`,
    study_item: { date, item_completions: [] },
  })
  const itu = contest({
    contest_subjects: [
      subject('s1', 'Português', [
        planned('t1', 'Crase', '2026-12-23'),
        planned('t2', 'Pontuação', '2026-12-15'),
        topic('t3', 'Regência'),
        topic('t4', 'Acentuação', '2026-12-21', 0, [
          review(1, '2026-12-22', true),
          review(7, '2026-12-28'),
        ]),
      ]),
      subject('s2', 'Matemática', [planned('t5', 'Frações', '2026-12-24')], 1),
    ],
  })
  const open = (path = '/estudos/cronograma') => {
    mocked.fetchContests.mockResolvedValue([itu])
    mocked.fetchContest.mockResolvedValue(itu)
    renderApp(path)
    return userEvent.setup()
  }

  it('mostra a semana, o que ficou para trás e o que não tem dia', async () => {
    open()
    const today = await screen.findByRole('region', { name: /^quarta, 23 de dezembro/ })
    expect(today).toHaveTextContent('hoje')
    expect(within(today).getByRole('checkbox', { name: /^Crase/ })).not.toBeChecked()
    expect(
      within(screen.getByRole('region', { name: /^terça, 22/ })).getByRole('checkbox', {
        name: /^Acentuação.*Revisão de 1 dia/,
      }),
    ).toBeChecked()
    expect(screen.getByRole('region', { name: /^sexta, 25/ })).toHaveTextContent('Livre')
    expect(screen.getByRole('progressbar', { name: '2 de 4 feitos nesta semana' })).toHaveAttribute(
      'aria-valuenow',
      '50',
    )
    expect(screen.getByRole('region', { name: 'Ficou para trás (1)' })).toHaveTextContent(
      'Pontuação',
    )
    expect(screen.getByText('Sem dia marcado (1)')).toBeInTheDocument()
  })

  it('muda de semana e filtra por matéria', async () => {
    const user = open()
    await user.selectOptions(await screen.findByLabelText('Matéria'), 'Matemática')
    expect(screen.getByRole('checkbox', { name: /^Frações/ })).toBeInTheDocument()
    expect(screen.queryByRole('checkbox', { name: /^Crase/ })).not.toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('Matéria'), 'Todas')
    await user.click(screen.getByRole('button', { name: 'Próxima semana' }))
    expect(screen.getByRole('region', { name: /^segunda, 28/ })).toHaveTextContent(
      'Revisão de 7 dias',
    )
    expect(screen.queryByRole('region', { name: /Ficou para trás/ })).not.toBeInTheDocument()
  })

  it('marca o estudo e a revisão como feitos', async () => {
    const user = open()
    mocked.setTopicStudied.mockResolvedValue()
    vi.mocked(itemsApi).completeOccurrence.mockResolvedValue()
    await user.click(await screen.findByRole('checkbox', { name: /^Crase/ }))
    expect(mocked.setTopicStudied).toHaveBeenCalledWith('t1', '2026-12-23')
    await user.click(screen.getByRole('button', { name: 'Próxima semana' }))
    await user.click(screen.getByRole('checkbox', { name: /^Acentuação/ }))
    expect(vi.mocked(itemsApi).completeOccurrence).toHaveBeenCalledWith('r7', '2026-12-28')
  })

  it('a caixa responde na hora e volta se não der para salvar', async () => {
    const user = open()
    let fail: (error: Error) => void = () => {}
    mocked.setTopicStudied.mockReturnValue(new Promise((_, reject) => (fail = reject)))
    const box = await screen.findByRole('checkbox', { name: /^Crase/ })
    await user.click(box)
    expect(screen.getByRole('checkbox', { name: /^Crase/ })).toBeChecked()
    fail(new Error('rede'))
    expect(await screen.findByText(/Não deu para salvar agora/)).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('checkbox', { name: /^Crase/ })).not.toBeChecked())
  })

  it('muda o dia do estudo, tira do cronograma e remarca a revisão', async () => {
    const user = open()
    mocked.planTopic.mockResolvedValue()
    const change = async (name: string) => {
      await user.click(await screen.findByRole('button', { name }))
      return screen.getByRole('dialog')
    }
    let dialog = await change('Mudar o dia: Crase, Estudo')
    await user.clear(within(dialog).getByLabelText('Dia'))
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    expect(within(dialog).getByText('Escolha um dia.')).toBeInTheDocument()
    await user.type(within(dialog).getByLabelText('Dia'), '2026-12-26')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(mocked.planTopic).toHaveBeenCalledWith('t1', '2026-12-26'))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    dialog = await change('Mudar o dia: Frações, Estudo')
    await user.click(within(dialog).getByRole('button', { name: 'Tirar do cronograma' }))
    await waitFor(() => expect(mocked.planTopic).toHaveBeenCalledWith('t5', null))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: 'Próxima semana' }))
    dialog = await change('Mudar o dia: Acentuação, Revisão de 7 dias')
    expect(within(dialog).queryByRole('button', { name: /Tirar/ })).not.toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    await waitFor(() =>
      expect(vi.mocked(itemsApi).updateItem).toHaveBeenCalledWith('r7', { date: '2026-12-28' }),
    )
  })

  it('sem concurso, mostra por onde começar', async () => {
    mocked.fetchContests.mockResolvedValue([])
    renderApp('/estudos/cronograma')
    expect(await screen.findByText('Nada para mostrar ainda.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ir para os concursos' })).toHaveAttribute(
      'href',
      '/estudos?aba=concursos',
    )
  })
})
