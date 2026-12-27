import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Profile } from '../../lib/db'
import { renderApp } from '../../test/renderApp'
import * as inboxApi from '../inbox/api'
import * as itemsApi from '../items/api'
import * as practiceApi from '../practice/api'
import * as api from './api'

vi.mock('../google-calendar/api')
vi.mock('./api')
vi.mock('../items/api')
vi.mock('../inbox/api')
vi.mock('../practice/api')
const mocked = vi.mocked(api)

let saved: Profile

beforeEach(() => {
  vi.resetAllMocks()
  localStorage.clear()
  delete document.documentElement.dataset.theme
  saved = {
    id: 'user-1',
    display_name: 'Lívia',
    avatar_url: null,
    avatar_path: null,
    theme: 'claro',
    notify_reminders: true,
    notify_daily_summary: false,
    created_at: '',
    updated_at: '',
  }
  mocked.fetchProfile.mockImplementation(() => Promise.resolve(saved))
  mocked.updateProfile.mockImplementation((_id, changes) => {
    saved = { ...saved, ...changes }
    return Promise.resolve()
  })
  mocked.fetchPhotoUrl.mockResolvedValue('https://exemplo.dev/foto.jpg')
  vi.mocked(itemsApi).fetchItems.mockResolvedValue([])
  vi.mocked(itemsApi).fetchCompletions.mockResolvedValue([])
  vi.mocked(inboxApi).fetchInbox.mockResolvedValue([])
  vi.mocked(practiceApi).fetchPracticeCourses.mockResolvedValue([])
  vi.mocked(practiceApi).fetchPracticeLogs.mockResolvedValue([])
})

const theme = () => document.documentElement.dataset.theme

describe('configurações', () => {
  it('muda o nome das saudações', async () => {
    const user = userEvent.setup()
    const { router } = renderApp('/configuracoes')
    const name = await screen.findByLabelText('Nome nas saudações')
    await user.clear(name)
    await user.click(screen.getByRole('button', { name: 'Salvar nome' }))
    expect(screen.getByText('Como podemos te chamar?')).toBeInTheDocument()
    await user.type(name, ' Lili ')
    await user.click(screen.getByRole('button', { name: 'Salvar nome' }))
    await waitFor(() =>
      expect(mocked.updateProfile).toHaveBeenCalledWith('user-1', { display_name: 'Lili' }),
    )
    await router.navigate('/')
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
        'Que bom ter você por aqui, Lili.',
      ),
    )
  })

  it('liga o tema escuro na hora e guarda no aparelho', async () => {
    const user = userEvent.setup()
    renderApp('/configuracoes')
    const group = await screen.findByRole('group', { name: 'Tema' })
    expect(within(group).getByRole('radio', { name: 'Claro' })).toBeChecked()
    await user.click(within(group).getByRole('radio', { name: 'Escuro' }))
    await waitFor(() => expect(theme()).toBe('escuro'))
    expect(localStorage.getItem('lune:theme')).toBe('escuro')
    expect(mocked.updateProfile).toHaveBeenCalledWith('user-1', { theme: 'escuro' })
    await user.click(within(group).getByRole('radio', { name: 'Claro' }))
    await waitFor(() => expect(theme()).toBeUndefined())
  })

  it('se não salvar, o tema volta e a pessoa é avisada', async () => {
    const user = userEvent.setup()
    mocked.updateProfile.mockRejectedValue(new Error('x'))
    renderApp('/configuracoes')
    await user.click(await screen.findByRole('radio', { name: 'Escuro' }))
    expect(await screen.findByText(/Não deu para salvar agora/)).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('radio', { name: 'Claro' })).toBeChecked())
    expect(theme()).toBeUndefined()
  })

  it('o tema do perfil vale em qualquer tela', async () => {
    saved.theme = 'escuro'
    renderApp('/mais')
    await waitFor(() => expect(theme()).toBe('escuro'))
  })

  it('guarda as preferências de notificação', async () => {
    const user = userEvent.setup()
    renderApp('/configuracoes')
    const summary = await screen.findByRole('checkbox', { name: 'Resumo do dia' })
    expect(screen.getByRole('checkbox', { name: 'Lembretes dos itens' })).toBeChecked()
    await user.click(summary)
    expect(mocked.updateProfile).toHaveBeenCalledWith('user-1', { notify_daily_summary: true })
    await waitFor(() => expect(summary).toBeChecked())
  })

  it('envia uma foto e recusa o que não é imagem', async () => {
    const user = userEvent.setup({ applyAccept: false })
    renderApp('/configuracoes')
    const input = await screen.findByLabelText('Enviar foto')
    await user.upload(input, new File(['x'], 'a.pdf', { type: 'application/pdf' }))
    expect(screen.getByRole('alert')).toHaveTextContent('JPG, PNG')
    expect(mocked.saveProfilePhoto).not.toHaveBeenCalled()
    const photo = new File(['x'], 'eu.png', { type: 'image/png' })
    await user.upload(input, photo)
    await waitFor(() => expect(mocked.saveProfilePhoto).toHaveBeenCalledWith(saved, photo))
    expect(await screen.findByText('Foto atualizada.')).toBeInTheDocument()
  })

  it('tira a foto enviada', async () => {
    const user = userEvent.setup()
    saved.avatar_path = 'user-1/perfil/x.jpg'
    renderApp('/configuracoes')
    await user.click(await screen.findByRole('button', { name: 'Tirar foto enviada' }))
    await waitFor(() => expect(mocked.saveProfilePhoto).toHaveBeenCalledWith(saved, null))
  })
})
