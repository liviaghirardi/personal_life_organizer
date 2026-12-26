import type { CareerCourse } from '../../lib/db'
import { supabase } from '../../lib/supabase'
import { saveCareerCourse } from './api'

vi.mock('../../lib/supabase', () => ({
  supabase: { from: vi.fn(), storage: { from: vi.fn() } },
}))

const values = {
  name: 'SQL',
  institution: null,
  hours: null,
  progress: 100,
  completed_on: null,
}
const old = {
  id: 'c1',
  certificate_path: 'u/certificados/velho.pdf',
  certificate_name: 'velho.pdf',
} as CareerCourse
const pdf = new File(['x'], 'novo.pdf', { type: 'application/pdf' })

let calls: string[]
let row: Record<string, unknown>
let dbError: Error | null

beforeEach(() => {
  calls = []
  dbError = null
  const write = (name: string) => (sent: Record<string, unknown>) => {
    calls.push(name)
    row = sent
    const result = { error: dbError }
    return Object.assign(Promise.resolve(result), { eq: () => Promise.resolve(result) })
  }
  vi.mocked(supabase.from).mockReturnValue({
    insert: write('insert'),
    update: write('update'),
  } as never)
  vi.mocked(supabase.storage.from).mockReturnValue({
    upload: (path: string) => {
      calls.push(`upload ${path.split('-').at(-1)}`)
      return Promise.resolve({ error: null })
    },
    remove: ([path]: string[]) => {
      calls.push(`remove ${path.split(/[-/]/).at(-1)}`)
      return Promise.resolve({ error: null })
    },
  } as never)
})

describe('salvar curso com certificado', () => {
  it('troca: envia o novo, salva e só então apaga o antigo', async () => {
    await saveCareerCourse({ userId: 'u', course: old, values, certificate: pdf })
    expect(calls).toEqual(['upload novo.pdf', 'update', 'remove velho.pdf'])
    expect(row.certificate_name).toBe('novo.pdf')
    expect(row.certificate_path).toMatch(/^u\/certificados\/.+-novo\.pdf$/)
  })

  it('se salvar falhar, apaga o novo e mantém o antigo', async () => {
    dbError = new Error('falhou')
    await expect(
      saveCareerCourse({ userId: 'u', course: old, values, certificate: pdf }),
    ).rejects.toThrow('falhou')
    expect(calls).toEqual(['upload novo.pdf', 'update', 'remove novo.pdf'])
  })

  it('sem mexer no certificado, não toca nos arquivos', async () => {
    await saveCareerCourse({ userId: 'u', course: old, values })
    expect(calls).toEqual(['update'])
    expect(row).not.toHaveProperty('certificate_path')
  })

  it('tirar o certificado limpa o curso e apaga o arquivo', async () => {
    await saveCareerCourse({ userId: 'u', course: old, values, certificate: null })
    expect(calls).toEqual(['update', 'remove velho.pdf'])
    expect(row).toMatchObject({ certificate_path: null, certificate_name: null })
  })
})
