import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { zip } from '../../lib/zip'
import { renderApp } from '../../test/renderApp'
import { setPin, lock } from '../pin/pin'
import { lookupsOf, moduleFiles, TABLE_NAMES, toCsv, toJson } from './backup'
import * as backupApi from './backupApi'

vi.mock('../google-calendar/api')
vi.mock('./api')
vi.mock('./backupApi')
vi.mock('../items/api')
vi.mock('../inbox/api')
vi.mock('../practice/api')
const mocked = vi.mocked(backupApi)

const downloads: { name: string; blob: Blob }[] = []

beforeEach(() => {
  vi.resetAllMocks()
  localStorage.clear()
  lock()
  downloads.length = 0
  let last: Blob
  URL.createObjectURL = (b) => {
    last = b as Blob
    return 'blob:x'
  }
  URL.revokeObjectURL = () => {}
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    downloads.push({ name: this.download, blob: last })
  })
})

describe('toCsv', () => {
  const row = {
    id: 't1',
    user_id: 'u',
    amount: 1234.5,
    description: 'Mercado; "feira"',
    is_reserve: false,
    account_id: 'a1',
    occurred_on: '2026-12-27',
    notes: null,
  }

  it('troca ids por nomes e escreve do jeito que o Excel em português lê', () => {
    const csv = toCsv('transactions', {
      transactions: [row],
      bank_accounts: [{ id: 'a1', name: 'Banco' }],
    })
    expect(csv).toBe(
      '\uFEFFValor;Descrição;Reserva;Conta bancária;Data;Observações\r\n' +
        '1234,5;"Mercado; ""feira""";Não;Banco;2026-12-27;\r\n',
    )
  })

  it('não deixa um texto virar fórmula, mas mantém número negativo', () => {
    const csv = toCsv('transactions', {
      transactions: [{ description: '=HYPERLINK("x")', amount: -5 }],
    })
    expect(csv).toContain(`"'=HYPERLINK(""x"")";-5`)
  })

  it('usa o curso de prática nos registros de prática', () => {
    const data = { practice_logs: [{ course_id: 'c' }] }
    expect(lookupsOf(data)).toEqual(['practice_courses'])
    expect(
      toCsv('practice_logs', { ...data, practice_courses: [{ id: 'c', name: 'Inglês' }] }),
    ).toContain('Inglês')
  })

  it('check-ins usam a meta pessoal, não a financeira', () => {
    const data = { goal_checkins: [{ goal_id: 'g', value: 3 }] }
    expect(lookupsOf(data)).toEqual(['goals'])
    expect(toCsv('goal_checkins', { ...data, goals: [{ id: 'g', title: 'Ler 12 livros' }] })).toBe(
      '\uFEFFMeta;Alcançado até aqui\r\nLer 12 livros;3\r\n',
    )
  })

  it('marcadores ficam numa célula só e não viram fórmula', () => {
    expect(toCsv('projects', { projects: [{ tags: ['=1+1', 'dev'] }] })).toContain("'=1+1, dev")
  })

  it('tabelas vazias e de outros módulos não viram planilha', () => {
    const files = moduleFiles('financeiro', {
      transactions: [row],
      budgets: [],
      items: [{ id: 'i' }],
    })
    expect(files.map((f) => f.name)).toEqual(['lancamentos.csv'])
  })
})

it('o JSON guarda os dados como estão no banco', () => {
  const tables = { items: [{ id: 'i', title: '=oi', date: null }] }
  expect(JSON.parse(toJson(tables))).toMatchObject({ app: 'LUNÉ', version: 1, tables })
})

it('zip tem uma entrada por arquivo', () => {
  const bytes = zip([
    { name: 'a.csv', text: 'olá' },
    { name: 'b.csv', text: '' },
  ])
  const view = new DataView(bytes.buffer)
  const end = bytes.length - 22
  expect(view.getUint32(end, true)).toBe(0x06054b50)
  expect(view.getUint16(end + 10, true)).toBe(2)
  // CRC-32 conhecido de "123456789".
  expect(new DataView(zip([{ name: 'x', text: '123456789' }]).buffer).getUint32(14, true)).toBe(
    0xcbf43926,
  )
})

describe('cartão de cópia', () => {
  it('baixa tudo em JSON e um módulo em zip', async () => {
    const user = userEvent.setup()
    mocked.fetchEverything.mockResolvedValue({ items: [{ id: 'i1' }] })
    mocked.fetchModule.mockResolvedValue({ budgets: [{ id: 'b', category: 'Lazer' }] })
    renderApp('/configuracoes')
    await user.click(await screen.findByRole('button', { name: 'Baixar tudo (JSON)' }))
    await waitFor(() => expect(downloads).toHaveLength(1))
    expect(downloads[0]!.name).toMatch(/^lune-backup-\d{4}-\d\d-\d\d\.json$/)

    await user.selectOptions(screen.getByLabelText('Planilhas (CSV) de'), 'Financeiro')
    await user.click(screen.getByRole('button', { name: 'Baixar planilhas' }))
    await waitFor(() => expect(downloads).toHaveLength(2))
    expect(mocked.fetchModule).toHaveBeenCalledWith('financeiro')
    expect(downloads[1]!.name).toMatch(/^lune-financeiro-.*\.zip$/)
  })

  it('avisa quando falha, sem baixar um arquivo incompleto', async () => {
    const user = userEvent.setup()
    mocked.fetchEverything.mockRejectedValue(new Error('x'))
    renderApp('/configuracoes')
    await user.click(await screen.findByRole('button', { name: 'Baixar tudo (JSON)' }))
    expect(await screen.findByText(/Não deu para preparar o arquivo/)).toBeInTheDocument()
    expect(downloads).toHaveLength(0)
  })

  it('pede o PIN antes de exportar', async () => {
    const user = userEvent.setup()
    await setPin('user-1', '4826')
    lock()
    renderApp('/configuracoes')
    await screen.findByRole('heading', { name: 'Cópia dos seus dados' })
    expect(screen.queryByRole('button', { name: /Baixar tudo/ })).not.toBeInTheDocument()
    await user.type(screen.getByLabelText('PIN', { selector: 'input' }), '4826')
    await user.click(screen.getByRole('button', { name: 'Abrir' }))
    expect(await screen.findByRole('button', { name: /Baixar tudo/ })).toBeInTheDocument()
  })
})

it('todas as tabelas entram na cópia completa', () => {
  expect(TABLE_NAMES).toHaveLength(56)
})
