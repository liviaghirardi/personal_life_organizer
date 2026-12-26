import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { CareerCourse } from '../../lib/db'
import { renderApp } from '../../test/renderApp'
import * as inboxApi from '../inbox/api'
import * as itemsApi from '../items/api'
import * as api from './api'

vi.mock('./api')
vi.mock('../items/api')
vi.mock('../inbox/api')
const mocked = vi.mocked(api)

const course = (overrides: Partial<CareerCourse> = {}): CareerCourse => ({
  id: 'c1',
  user_id: 'user-1',
  name: 'React Avançado',
  institution: 'Alura',
  hours: 40,
  progress: 100,
  completed_on: '2026-12-10',
  certificate_path: 'user-1/certificados/x-react.pdf',
  certificate_name: 'react.pdf',
  created_at: '',
  updated_at: '',
  ...overrides,
})
const ongoing = course({
  id: 'c2',
  name: 'Inglês técnico',
  progress: 60,
  completed_on: null,
  certificate_path: null,
  certificate_name: null,
})

beforeEach(() => {
  vi.resetAllMocks()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 23, 10, 0))
  mocked.fetchFeedbacks.mockResolvedValue([])
  mocked.fetchSelfReviews.mockResolvedValue([])
  mocked.fetchReviewReminder.mockResolvedValue(null)
  mocked.fetchCareerCourses.mockResolvedValue([course(), ongoing])
  vi.mocked(itemsApi).fetchItems.mockResolvedValue([])
  vi.mocked(itemsApi).fetchCompletions.mockResolvedValue([])
  vi.mocked(inboxApi).fetchInbox.mockResolvedValue([])
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const section = () => screen.findByRole('region', { name: 'Cursos e certificados' })

describe('Profissional: cursos e certificados', () => {
  it('mostra o progresso e os concluídos', async () => {
    renderApp('/estudos?aba=profissional')
    const rows = await within(await section()).findAllByRole('listitem')
    expect(within(rows[0]).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '60')
    expect(rows[1]).toHaveTextContent('Alura · 40 h')
    expect(rows[1]).toHaveTextContent('Concluído em 10/12/2026')
  })

  it('cadastra com certificado, e 100% sugere a data de hoje', async () => {
    const user = userEvent.setup({ applyAccept: false })
    mocked.fetchCareerCourses.mockResolvedValue([])
    renderApp('/estudos?aba=profissional')
    await user.click(
      await within(await section()).findByRole('button', { name: 'Cadastrar o primeiro' }),
    )
    const dialog = await screen.findByRole('dialog', { name: 'Novo curso' })
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    expect(within(dialog).getByText('Dê um nome ao curso.')).toBeInTheDocument()

    await user.type(within(dialog).getByLabelText('Curso'), 'SQL')
    expect(within(dialog).queryByLabelText(/Concluído em/)).not.toBeInTheDocument()
    const progress = within(dialog).getByLabelText('Progresso (%)')
    await user.clear(progress)
    await user.type(progress, '100')
    expect(within(dialog).getByLabelText(/Concluído em/)).toHaveValue('2026-12-23')

    const upload = within(dialog).getByLabelText('Enviar certificado')
    await user.upload(upload, new File(['x'], 'sql.docx'))
    expect(within(dialog).getByRole('alert')).toHaveTextContent('PDF ou imagem')
    const pdf = new File(['x'], 'sql.pdf', { type: 'application/pdf' })
    await user.upload(upload, pdf)
    expect(within(dialog).getByText('sql.pdf')).toBeInTheDocument()

    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(mocked.saveCareerCourse).toHaveBeenCalled())
    expect(mocked.saveCareerCourse.mock.calls[0][0]).toEqual({
      userId: 'user-1',
      course: undefined,
      values: {
        name: 'SQL',
        institution: null,
        hours: null,
        progress: 100,
        completed_on: '2026-12-23',
      },
      certificate: pdf,
    })
  })

  it('edita o progresso sem mexer no certificado, tira o certificado e exclui', async () => {
    const user = userEvent.setup()
    renderApp('/estudos?aba=profissional')
    const s = await section()
    const openForm = async () => {
      await user.click(await within(s).findByRole('button', { name: 'Editar React Avançado' }))
      return screen.findByRole('dialog', { name: 'Editar curso' })
    }
    const closed = () => waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

    let dialog = await openForm()
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    await closed()
    expect(mocked.saveCareerCourse.mock.calls[0][0].certificate).toBeUndefined()

    dialog = await openForm()
    await user.click(within(dialog).getByRole('button', { name: 'Tirar certificado' }))
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    await closed()
    expect(mocked.saveCareerCourse.mock.calls[1][0].certificate).toBeNull()

    dialog = await openForm()
    await user.click(within(dialog).getByRole('button', { name: 'Excluir' }))
    const confirm = within(dialog).getByRole('group', { name: 'Confirmar exclusão' })
    expect(confirm).toHaveTextContent('e o certificado')
    await user.click(within(confirm).getByRole('button', { name: 'Excluir' }))
    await closed()
    expect(mocked.deleteCareerCourse.mock.calls[0][0].id).toBe('c1')
  })

  it('abre o certificado por um link temporário', async () => {
    const user = userEvent.setup()
    const win = { opener: {}, location: { href: '' }, close: vi.fn() }
    vi.spyOn(window, 'open').mockReturnValue(win as unknown as Window)
    mocked.certificateUrl.mockResolvedValue('https://exemplo.dev/react.pdf')
    renderApp('/estudos?aba=profissional')
    await user.click(
      await within(await section()).findByRole('button', {
        name: 'Ver certificado de React Avançado',
      }),
    )
    await waitFor(() => expect(win.location.href).toBe('https://exemplo.dev/react.pdf'))
    expect(mocked.certificateUrl).toHaveBeenCalledWith('user-1/certificados/x-react.pdf')
  })

  it('exporta em texto ou Markdown, copia e baixa', async () => {
    const user = userEvent.setup()
    renderApp('/estudos?aba=profissional')
    await user.click(await within(await section()).findByRole('button', { name: 'Exportar' }))
    const dialog = await screen.findByRole('dialog', { name: 'Exportar para o currículo' })
    const text = within(dialog).getByLabelText<HTMLTextAreaElement>('Lista de cursos')
    expect(text.value).toContain('• React Avançado · Alura · 40 h · dezembro de 2026')
    expect(text.value).not.toContain('Inglês')

    await user.click(within(dialog).getByRole('radio', { name: 'Markdown' }))
    await user.click(within(dialog).getByRole('checkbox', { name: /em andamento/ }))
    expect(text.value).toContain('- **Inglês técnico** · Alura · 40 h · em andamento')
    await user.click(within(dialog).getByRole('button', { name: 'Copiar' }))
    expect(await navigator.clipboard.readText()).toBe(text.value)

    const blobs: Blob[] = []
    URL.createObjectURL = (b) => {
      blobs.push(b as Blob)
      return 'blob:x'
    }
    URL.revokeObjectURL = () => {}
    let name = ''
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      name = this.download
    })
    await user.click(within(dialog).getByRole('button', { name: 'Baixar' }))
    expect(name).toBe('cursos.md')
    expect(blobs).toHaveLength(1)
  })
})
