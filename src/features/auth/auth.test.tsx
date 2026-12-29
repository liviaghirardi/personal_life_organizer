import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from '../../test/renderApp'
import { safeReturnPath } from './returnPath'

describe('login com Google', () => {
  it('manda para o login quem não está logada, lembrando a página', () => {
    const { router } = renderApp('/financeiro', { session: null })
    expect(router.state.location.pathname).toBe('/entrar')
    expect(router.state.location.search).toBe('?voltar=%2Ffinanceiro')
    expect(screen.getByRole('button', { name: 'Entrar com Google' })).toBeInTheDocument()
  })

  it('entra com Google e volta para a página pedida', async () => {
    const { auth } = renderApp('/entrar?voltar=%2Ffinanceiro', { session: null })
    await userEvent.click(screen.getByRole('button', { name: 'Entrar com Google' }))
    expect(auth.signInWithGoogle).toHaveBeenCalledWith('/financeiro')
  })

  it('mostra uma mensagem acolhedora se o login falhar', async () => {
    renderApp('/entrar', {
      session: null,
      signInWithGoogle: vi.fn().mockRejectedValue(new Error('offline')),
    })
    await userEvent.click(screen.getByRole('button', { name: 'Entrar com Google' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Não deu para entrar agora')
  })

  it('conta o motivo quando o Google devolve sem entrar', () => {
    renderApp('/', { session: null, signInError: 'access_denied' })
    expect(screen.getByRole('alert')).toHaveTextContent('Motivo: access_denied')
  })

  it('quem já está logada sai do login direto para o app', () => {
    const { router } = renderApp('/entrar')
    expect(router.state.location.pathname).toBe('/')
  })

  it('mostra o carregamento enquanto lê a sessão salva', () => {
    renderApp('/', { session: null, loading: true })
    expect(screen.getByRole('status', { name: 'Carregando' })).toBeInTheDocument()
  })

  it('sai da conta pelo menu lateral', async () => {
    const { auth } = renderApp('/')
    await userEvent.click(screen.getByRole('button', { name: 'Sair' }))
    expect(auth.signOut).toHaveBeenCalled()
  })

  it('não leva o erro de uma tentativa para a próxima', () => {
    const problem = 'error=server_error&error_code=unexpected_failure&error_description=x+y'
    expect(safeReturnPath(`/?${problem}`)).toBe('/')
    expect(safeReturnPath(`/estudos?aba=cursos&${problem}`)).toBe('/estudos?aba=cursos')
  })

  it('só aceita voltar para caminhos internos', () => {
    expect(safeReturnPath('/agenda?dia=2')).toBe('/agenda?dia=2')
    expect(safeReturnPath('https://golpe.com')).toBe('/')
    expect(safeReturnPath('//golpe.com')).toBe('/')
    expect(safeReturnPath(null)).toBe('/')
  })
})
