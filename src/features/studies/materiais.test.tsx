import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Material } from '../../lib/db'
import { renderApp } from '../../test/renderApp'
import * as inboxApi from '../inbox/api'
import * as itemsApi from '../items/api'
import * as api from './api'
import type { CourseWithGrades } from './api'

vi.mock('./api')
vi.mock('../items/api')
vi.mock('../inbox/api')
const mocked = vi.mocked(api)

const stamp = '2026-12-21T12:00:00Z'
const course: CourseWithGrades = {
  id: 'd1',
  user_id: 'u',
  name: 'Frameworks Front-end',
  code: 'FF',
  color: '#E9DDF0',
  teacher: null,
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

function material(overrides: Partial<Material> = {}): Material {
  return {
    id: 'm1',
    user_id: 'u',
    course_id: 'd1',
    kind: 'arquivo',
    title: 'Slides da aula 3',
    url: null,
    storage_path: 'user-1/d1/x-slides.pdf',
    mime_type: 'application/pdf',
    size_bytes: 2_500_000,
    created_at: stamp,
    ...overrides,
  }
}

const link = material({
  id: 'm2',
  kind: 'link',
  title: 'Documentação do React',
  url: 'https://react.dev/',
  storage_path: null,
  mime_type: null,
  size_bytes: null,
})

beforeEach(() => {
  vi.resetAllMocks()
  mocked.fetchCourse.mockResolvedValue(course)
  mocked.fetchMaterials.mockResolvedValue([])
  mocked.fetchPages.mockResolvedValue([])
  mocked.fetchDeadlines.mockResolvedValue([])
  vi.mocked(itemsApi).fetchItems.mockResolvedValue([])
  vi.mocked(inboxApi).fetchInbox.mockResolvedValue([])
})

const section = () => screen.findByRole('region', { name: 'Materiais' })

describe('materiais da disciplina', () => {
  it('abre pela aba e lista arquivos e links', async () => {
    const user = userEvent.setup()
    mocked.fetchMaterials.mockResolvedValue([material(), link])
    const { router } = renderApp('/estudos/disciplinas/d1')

    await user.click(await screen.findByRole('tab', { name: 'Materiais' }))
    expect(router.state.location.search).toBe('?aba=materiais')
    const s = await section()
    expect(mocked.fetchMaterials).toHaveBeenCalledWith('d1')
    expect(within(s).getByText('2 materiais')).toBeInTheDocument()
    expect(within(s).getByRole('button', { name: 'Abrir Slides da aula 3' })).toBeInTheDocument()
    expect(within(s).getByText(/^PDF · 2,4 MB/)).toBeInTheDocument()
    const a = within(s).getByRole('link', { name: 'Documentação do React (abre em nova aba)' })
    expect(a).toHaveAttribute('href', 'https://react.dev/')
    expect(a).toHaveAttribute('rel', 'noopener noreferrer')
  })

  it('envia arquivos e recusa os grandes demais', async () => {
    const user = userEvent.setup()
    mocked.uploadMaterial.mockResolvedValue(material())
    renderApp('/estudos/disciplinas/d1?aba=materiais')
    const s = await section()
    expect(await within(s).findByText(/Nenhum material ainda/)).toBeInTheDocument()

    const ok = new File(['%PDF'], 'Lista 1.pdf', { type: 'application/pdf' })
    const big = new File(['x'], 'aula.mp4', { type: 'video/mp4' })
    Object.defineProperty(big, 'size', { value: 60 * 1024 * 1024 })
    await user.upload(within(s).getByLabelText('Enviar arquivos'), [ok, big])

    await waitFor(() => expect(mocked.uploadMaterial).toHaveBeenCalledTimes(1))
    expect(mocked.uploadMaterial).toHaveBeenCalledWith('user-1', 'd1', ok)
    expect(within(s).getByRole('alert')).toHaveTextContent('"aula.mp4" passa de 50 MB.')
    expect(await screen.findByText('Arquivo enviado.')).toBeInTheDocument()
    await waitFor(() => expect(mocked.fetchMaterials).toHaveBeenCalledTimes(2))
  })

  it('avisa quando o envio falha', async () => {
    const user = userEvent.setup()
    mocked.uploadMaterial.mockRejectedValue(new Error('rede'))
    renderApp('/estudos/disciplinas/d1?aba=materiais')
    const s = await section()
    await user.upload(within(s).getByLabelText('Enviar arquivos'), new File(['a'], 'a.pdf'))
    expect(await within(s).findByRole('alert')).toHaveTextContent(
      'Não deu para enviar "a.pdf". Tente de novo.',
    )
  })

  it('salva um link completando o https', async () => {
    const user = userEvent.setup()
    mocked.createLinkMaterial.mockResolvedValue(link)
    renderApp('/estudos/disciplinas/d1?aba=materiais')
    const s = await section()
    const form = within(s).getByRole('form', { name: 'Salvar link' })

    await user.click(within(form).getByRole('button', { name: 'Salvar link' }))
    expect(within(form).getByLabelText('Link')).toHaveFocus()
    expect(within(form).getByText(/Cole um endereço válido/)).toBeInTheDocument()

    await user.type(within(form).getByLabelText('Link'), 'react.dev/learn')
    await user.click(within(form).getByRole('button', { name: 'Salvar link' }))
    await waitFor(() =>
      expect(mocked.createLinkMaterial).toHaveBeenCalledWith({
        course_id: 'd1',
        url: 'https://react.dev/learn',
        title: 'react.dev',
      }),
    )
    expect(await screen.findByText('Link salvo.')).toBeInTheDocument()
    expect(within(form).getByLabelText('Link')).toHaveValue('')
  })

  it('abre o arquivo por um link temporário', async () => {
    const user = userEvent.setup()
    const win = { opener: {}, location: { href: '' }, close: vi.fn() }
    const open = vi.spyOn(window, 'open').mockReturnValue(win as unknown as Window)
    mocked.fetchMaterials.mockResolvedValue([material()])
    mocked.materialFileUrl.mockResolvedValue('https://storage.example/assinado')
    renderApp('/estudos/disciplinas/d1?aba=materiais')

    await user.click(await screen.findByRole('button', { name: 'Abrir Slides da aula 3' }))
    expect(open).toHaveBeenCalledWith('', '_blank')
    expect(mocked.materialFileUrl).toHaveBeenCalledWith('user-1/d1/x-slides.pdf')
    await waitFor(() => expect(win.location.href).toBe('https://storage.example/assinado'))
    expect(win.opener).toBeNull()
    open.mockRestore()
  })

  it('renomeia e exclui com confirmação', async () => {
    const user = userEvent.setup()
    mocked.fetchMaterials.mockResolvedValue([material()])
    mocked.renameMaterial.mockResolvedValue()
    mocked.deleteMaterial.mockResolvedValue()
    renderApp('/estudos/disciplinas/d1?aba=materiais')

    await user.click(await screen.findByRole('button', { name: 'Renomear Slides da aula 3' }))
    const input = screen.getByLabelText('Novo nome de Slides da aula 3')
    await user.clear(input)
    await user.type(input, 'Slides · Hooks{Enter}')
    await waitFor(() => expect(mocked.renameMaterial).toHaveBeenCalledWith('m1', 'Slides · Hooks'))

    await user.click(screen.getByRole('button', { name: 'Excluir Slides da aula 3' }))
    const confirm = screen.getByRole('group', { name: 'Excluir Slides da aula 3?' })
    await user.click(within(confirm).getByRole('button', { name: 'Excluir' }))
    await waitFor(() =>
      expect(mocked.deleteMaterial).toHaveBeenCalledWith(expect.objectContaining({ id: 'm1' })),
    )
    expect(await screen.findByText('Arquivo excluído.')).toBeInTheDocument()
  })
})
