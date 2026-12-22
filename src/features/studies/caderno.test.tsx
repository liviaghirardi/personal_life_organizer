import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { NotebookPage, NotebookPageMeta } from '../../lib/db'
import { renderApp } from '../../test/renderApp'
import * as inboxApi from '../inbox/api'
import * as itemsApi from '../items/api'
import * as api from './api'
import type { CourseWithGrades } from './api'
import type { EditorChange } from './NotebookEditor'

vi.mock('./api')
vi.mock('../items/api')
vi.mock('../inbox/api')
// O editor de verdade (Tiptap) tem teste próprio; aqui basta um campo de texto.
vi.mock('./NotebookEditor', () => ({
  NotebookEditor: ({ label, onChange }: { label: string; onChange: (c: EditorChange) => void }) => (
    <textarea
      aria-label={label}
      onChange={(e) =>
        onChange({
          content: {
            type: 'doc',
            content: [{ type: 'paragraph', content: [{ type: 'text', text: e.target.value }] }],
          },
          text: e.target.value,
        })
      }
    />
  ),
}))
const mocked = vi.mocked(api)

const stamp = '2026-12-10T12:00:00Z'

const course: CourseWithGrades = {
  id: 'd1',
  user_id: 'u',
  name: 'Frameworks Front-end',
  code: 'FF',
  color: '#E9DDF0',
  teacher: 'Ana Souza',
  schedule: null,
  term: null,
  status: 'cursando',
  passing_grade: 6,
  position: 0,
  archived_at: null,
  created_at: stamp,
  updated_at: stamp,
  grades: [],
}

function meta(id: string, title: string, position: number, extra: Partial<NotebookPageMeta> = {}) {
  return {
    id,
    course_id: 'd1',
    title,
    tag: null,
    page_date: '2026-12-10',
    position,
    updated_at: stamp,
    ...extra,
  } satisfies NotebookPageMeta
}

function full(m: NotebookPageMeta): NotebookPage {
  return {
    ...m,
    user_id: 'u',
    content: { type: 'doc', content: [] },
    content_text: '',
    search: '',
    created_at: stamp,
  }
}

const p1 = meta('p1', 'Aula 12 · Hooks no React', 0, { tag: 'aula' })
const p2 = meta('p2', 'Resumo para a prova', 1, { tag: 'resumo', page_date: '2026-12-08' })

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(inboxApi).fetchInbox.mockResolvedValue([])
  vi.mocked(itemsApi).fetchItems.mockResolvedValue([])
  mocked.fetchCourse.mockResolvedValue(course)
  mocked.fetchDeadlines.mockResolvedValue([])
  mocked.fetchCourses.mockResolvedValue([])
  mocked.fetchPage.mockImplementation(async (id) => full(id === 'p2' ? p2 : p1))
  mocked.updatePage.mockResolvedValue({ updated_at: '2026-12-11T10:00:00Z' })
})

describe('caderno da disciplina', () => {
  it('abre no caderno e convida a criar a primeira página', async () => {
    mocked.fetchPages.mockResolvedValueOnce([]).mockResolvedValue([meta('nova', 'Sem título', 0)])
    mocked.createPage.mockResolvedValue(meta('nova', 'Sem título', 0))
    mocked.fetchPage.mockResolvedValue(full(meta('nova', 'Sem título', 0)))
    const user = userEvent.setup()
    const { router } = renderApp('/estudos/disciplinas/d1')

    expect(await screen.findByRole('tab', { name: 'Caderno', selected: true })).toBeInTheDocument()
    expect(
      await screen.findByText('O caderno de Frameworks Front-end está em branco.'),
    ).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Nova página' }))

    expect(mocked.createPage).toHaveBeenCalledWith('d1', 0)
    await waitFor(() => expect(router.state.location.search).toBe('?pagina=nova'))
    expect(await screen.findByLabelText('Título da página')).toHaveValue('')
  })

  it('lista as páginas e abre a primeira', async () => {
    mocked.fetchPages.mockResolvedValue([p1, p2])
    const user = userEvent.setup()
    renderApp('/estudos/disciplinas/d1')

    const nav = await screen.findByRole('navigation', { name: 'Páginas do caderno' })
    const first = within(nav).getByRole('button', {
      name: 'Aula 12 · Hooks no React, 10 dez · Aula',
    })
    expect(first).toHaveAttribute('aria-current', 'page')
    expect(
      within(nav).getByRole('button', { name: 'Resumo para a prova, 8 dez · Resumo' }),
    ).not.toHaveAttribute('aria-current')
    expect(await screen.findByLabelText('Título da página')).toHaveValue('Aula 12 · Hooks no React')

    await user.click(within(nav).getByRole('button', { name: /^Resumo para a prova,/ }))
    expect(await screen.findByLabelText('Título da página')).toHaveValue('Resumo para a prova')
    expect(screen.getByLabelText('Etiqueta')).toHaveValue('resumo')
  })

  it('renomeia pelo título e salva sozinho, atualizando a lista', async () => {
    mocked.fetchPages.mockResolvedValue([p1, p2])
    const user = userEvent.setup()
    renderApp('/estudos/disciplinas/d1')

    const title = await screen.findByLabelText('Título da página')
    await user.clear(title)
    await user.type(title, 'Hooks')

    await waitFor(() => expect(mocked.updatePage).toHaveBeenCalledWith('p1', { title: 'Hooks' }), {
      timeout: 3000,
    })
    // Uma gravação só para tudo o que foi digitado.
    expect(mocked.updatePage).toHaveBeenCalledTimes(1)
    expect(await screen.findByText('Salvo')).toBeInTheDocument()
    expect(
      within(screen.getByRole('navigation', { name: 'Páginas do caderno' })).getByRole('button', {
        name: 'Hooks, 10 dez · Aula',
      }),
    ).toBeInTheDocument()
  })

  it('salva o conteúdo do editor com o texto puro para a busca', async () => {
    mocked.fetchPages.mockResolvedValue([p1])
    const user = userEvent.setup()
    renderApp('/estudos/disciplinas/d1')

    await user.type(await screen.findByLabelText(/Conteúdo de/), 'useState guarda valor')
    await waitFor(() => expect(mocked.updatePage).toHaveBeenCalled(), { timeout: 3000 })
    expect(mocked.updatePage).toHaveBeenCalledWith('p1', {
      content: {
        type: 'doc',
        content: [
          { type: 'paragraph', content: [{ type: 'text', text: 'useState guarda valor' }] },
        ],
      },
      content_text: 'useState guarda valor',
    })
  })

  it('muda a etiqueta e a data da página', async () => {
    mocked.fetchPages.mockResolvedValue([p1])
    const user = userEvent.setup()
    renderApp('/estudos/disciplinas/d1')

    await user.selectOptions(await screen.findByLabelText('Etiqueta'), 'trabalho')
    await waitFor(() => expect(mocked.updatePage).toHaveBeenCalledWith('p1', { tag: 'trabalho' }), {
      timeout: 3000,
    })
  })

  it('reordena as páginas', async () => {
    mocked.fetchPages.mockResolvedValue([p1, p2])
    mocked.setPagePositions.mockResolvedValue()
    const user = userEvent.setup()
    renderApp('/estudos/disciplinas/d1')

    const nav = await screen.findByRole('navigation', { name: 'Páginas do caderno' })
    expect(
      within(nav).getByRole('button', { name: 'Subir Aula 12 · Hooks no React' }),
    ).toBeDisabled()
    // Depois de salvar, o servidor devolve a nova ordem.
    mocked.fetchPages.mockResolvedValue([
      { ...p2, position: 0 },
      { ...p1, position: 1 },
    ])
    await user.click(within(nav).getByRole('button', { name: 'Descer Aula 12 · Hooks no React' }))
    expect(mocked.setPagePositions).toHaveBeenCalledWith([
      { id: 'p2', position: 0 },
      { id: 'p1', position: 1 },
    ])
    const order = () =>
      within(nav)
        .getAllByRole('button', { name: /, \d+ dez/ })
        .map((b) => b.getAttribute('aria-label'))
    await waitFor(() =>
      expect(order()).toEqual([
        'Resumo para a prova, 8 dez · Resumo',
        'Aula 12 · Hooks no React, 10 dez · Aula',
      ]),
    )
  })

  it('exclui uma página depois de confirmar e abre a vizinha', async () => {
    mocked.fetchPages.mockResolvedValue([p1, p2])
    mocked.deletePage.mockResolvedValue()
    const user = userEvent.setup()
    const { router } = renderApp('/estudos/disciplinas/d1')

    const nav = await screen.findByRole('navigation', { name: 'Páginas do caderno' })
    await user.click(within(nav).getByRole('button', { name: 'Excluir Aula 12 · Hooks no React' }))
    const confirm = within(nav).getByRole('group', {
      name: 'Confirmar exclusão de Aula 12 · Hooks no React',
    })
    mocked.fetchPages.mockResolvedValue([p2])
    await user.click(within(confirm).getByRole('button', { name: 'Excluir' }))

    expect(mocked.deletePage).toHaveBeenCalledWith('p1')
    await waitFor(() => expect(router.state.location.search).toBe('?pagina=p2'))
    expect(await screen.findByText('"Aula 12 · Hooks no React" excluída.')).toBeInTheDocument()
  })
})

describe('propriedades e abas', () => {
  it('edita professor(a) e status no lugar', async () => {
    mocked.fetchPages.mockResolvedValue([])
    mocked.updateCourse.mockResolvedValue()
    const user = userEvent.setup()
    renderApp('/estudos/disciplinas/d1')

    const teacher = await screen.findByLabelText('Professor(a)')
    await user.clear(teacher)
    await user.type(teacher, 'Rui Lima{Enter}')
    expect(mocked.updateCourse).toHaveBeenCalledWith('d1', { teacher: 'Rui Lima' })

    await user.type(screen.getByLabelText('Horário'), '   ')
    await user.tab()
    expect(mocked.updateCourse).toHaveBeenCalledTimes(1)

    await user.selectOptions(screen.getByLabelText('Status'), 'concluida')
    expect(mocked.updateCourse).toHaveBeenLastCalledWith('d1', { status: 'concluida' })
  })

  it('troca de aba com o teclado', async () => {
    mocked.fetchPages.mockResolvedValue([])
    const user = userEvent.setup()
    renderApp('/estudos/disciplinas/d1')

    const tab = await screen.findByRole('tab', { name: 'Caderno' })
    tab.focus()
    await user.keyboard('{ArrowRight}')
    expect(screen.getByRole('tab', { name: 'Notas e prazos', selected: true })).toHaveFocus()
    expect(await screen.findByRole('heading', { name: 'Avaliações' })).toBeInTheDocument()
  })
})
