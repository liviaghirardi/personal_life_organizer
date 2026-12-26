import type { CareerCourse } from '../../lib/db'
import {
  certificatePath,
  certificateProblem,
  exportCourses,
  readCourseDraft,
  sortCourses,
} from './courses'

const course = (overrides: Partial<CareerCourse>): CareerCourse => ({
  id: 'c',
  user_id: 'u',
  name: 'React',
  institution: null,
  hours: null,
  progress: 0,
  completed_on: null,
  certificate_path: null,
  certificate_name: null,
  created_at: '',
  updated_at: '',
  ...overrides,
})

const list = [
  course({ id: 'sem-data', name: 'Git', progress: 100 }),
  course({ id: 'antigo', name: 'SQL', progress: 100, completed_on: '2025-03-10' }),
  course({
    id: 'novo',
    name: 'C# [básico]',
    institution: 'Alura',
    hours: 40,
    progress: 100,
    completed_on: '2026-12-10',
  }),
  course({ id: 'comeco', name: 'Go', progress: 10 }),
  course({ id: 'meio', name: 'Inglês', institution: 'Senac', progress: 60 }),
]

describe('cursos da carreira', () => {
  it('em andamento primeiro, depois os concluídos do mais novo ao mais antigo', () => {
    expect(sortCourses(list).map((c) => c.id)).toEqual([
      'meio',
      'comeco',
      'novo',
      'antigo',
      'sem-data',
    ])
  })

  it('exporta em texto só os concluídos', () => {
    expect(exportCourses(list, 'texto', false)).toBe(
      'Cursos e certificados\n\n' +
        '• C# [básico] · Alura · 40 h · dezembro de 2026\n' +
        '• SQL · março de 2025\n' +
        '• Git\n',
    )
  })

  it('exporta em Markdown, com os em andamento e sem quebrar a formatação', () => {
    expect(exportCourses(list, 'markdown', true)).toBe(
      '## Cursos e certificados\n\n' +
        '- **C\\# \\[básico\\]** · Alura · 40 h · dezembro de 2026\n' +
        '- **SQL** · março de 2025\n' +
        '- **Git**\n' +
        '- **Inglês** · Senac · em andamento\n' +
        '- **Go** · em andamento\n',
    )
  })

  it('sem nada para exportar, devolve vazio', () => {
    expect(exportCourses([course({ progress: 50 })], 'texto', false)).toBe('')
  })

  it('confere o formulário', () => {
    const draft = {
      name: ' React ',
      institution: ' ',
      hours: '40',
      progress: '100',
      completed_on: '2026-12-01',
    }
    const today = '2026-12-23'
    expect(readCourseDraft(draft, today).values).toEqual({
      name: 'React',
      institution: null,
      hours: 40,
      progress: 100,
      completed_on: '2026-12-01',
    })
    // Fora de 100%, a data não vai.
    expect(readCourseDraft({ ...draft, progress: '80' }, today).values?.completed_on).toBeNull()
    expect(
      Object.keys(
        readCourseDraft({ ...draft, name: '', hours: '0', progress: '101' }, today).errors ?? {},
      ),
    ).toEqual(['name', 'hours', 'progress'])
    expect(
      readCourseDraft({ ...draft, completed_on: '2026-12-24' }, today).errors?.completed_on,
    ).toBeTruthy()
  })

  it('certificado: PDF ou imagem, na pasta da pessoa', () => {
    expect(certificatePath('u1', 'Certificação SQL.pdf', 'x')).toBe(
      'u1/certificados/x-Certificacao-SQL.pdf',
    )
    expect(certificateProblem(new File(['a'], 'a.pdf', { type: 'application/pdf' }))).toBeNull()
    expect(certificateProblem(new File(['a'], 'a.jpg'))).toBeNull()
    expect(certificateProblem(new File(['a'], 'a.docx'))).toMatch(/PDF ou imagem/)
    expect(certificateProblem(new File([], 'a.pdf', { type: 'application/pdf' }))).toMatch(/vazio/)
  })
})
