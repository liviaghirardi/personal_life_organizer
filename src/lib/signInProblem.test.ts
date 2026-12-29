import { signInProblem } from './signInProblem'

describe('motivo do login que falhou', () => {
  it('usa a causa conhecida, sem o resto da descrição', () => {
    const error = {
      message: 'Unable to exchange external code: 4/0Abc',
      details: { error: 'server_error', code: 'unexpected_failure' },
    }
    expect(signInProblem(error)).toBe('Unable to exchange external code')
  })

  it('sem causa conhecida, usa o código', () => {
    const details = { error: 'access_denied', code: 'unspecified_code' }
    expect(signInProblem({ message: 'qualquer', details })).toBe('access_denied')
    expect(signInProblem({ name: 'AuthRetryableFetchError' })).toBe('AuthRetryableFetchError')
  })

  it('não repete texto livre vindo do endereço', () => {
    const details = { error: 'ligue para este número', code: 'unspecified_code' }
    expect(signInProblem({ message: 'golpe', details })).toBe('desconhecido')
  })
})
