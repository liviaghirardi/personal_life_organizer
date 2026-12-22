import type { Material } from '../../lib/db'
import {
  fileKind,
  fileProblem,
  fileTitle,
  formatBytes,
  hostOf,
  MAX_FILE_BYTES,
  materialMeta,
  normalizeUrl,
  safeFileName,
  storagePath,
  validateLink,
} from './materials'

function material(overrides: Partial<Material> = {}): Material {
  return {
    id: 'm1',
    user_id: 'u',
    course_id: 'd1',
    kind: 'arquivo',
    title: 'Slides',
    url: null,
    storage_path: 'u/d1/x-slides.pdf',
    mime_type: 'application/pdf',
    size_bytes: 2_500_000,
    created_at: '2026-12-21T12:00:00Z',
    ...overrides,
  }
}

describe('arquivos', () => {
  it('limpa o nome para o Storage e mantém a extensão', () => {
    expect(safeFileName('Aula 3 – Revisão.pdf')).toBe('Aula-3-Revisao.pdf')
    expect(safeFileName('çãé ü.docx')).toBe('cae-u.docx')
    expect(safeFileName('###.pdf')).toBe('arquivo.pdf')
    expect(safeFileName('.env')).toBe('env')
    expect(safeFileName(`${'a'.repeat(200)}.png`)).toBe(`${'a'.repeat(80)}.png`)
  })

  it('monta o caminho na pasta da pessoa e da disciplina', () => {
    expect(storagePath('u1', 'd1', 'Lista 1.pdf', 'abc')).toBe('u1/d1/abc-Lista-1.pdf')
  })

  it('título é o nome sem extensão', () => {
    expect(fileTitle('Lista de exercícios 2.pdf')).toBe('Lista de exercícios 2')
    expect(fileTitle('LEIAME')).toBe('LEIAME')
    expect(fileTitle('.gitignore')).toBe('.gitignore')
  })

  it('formata tamanhos', () => {
    expect(formatBytes(800)).toBe('800 B')
    expect(formatBytes(150 * 1024)).toBe('150 KB')
    expect(formatBytes(2.5 * 1024 * 1024)).toBe('2,5 MB')
    expect(formatBytes(42 * 1024 * 1024)).toBe('42 MB')
  })

  it('recusa arquivo vazio ou grande demais', () => {
    expect(fileProblem(new File(['x'], 'a.pdf'))).toBeNull()
    expect(fileProblem(new File([], 'vazio.txt'))).toBe('"vazio.txt" está vazio.')
    const big = new File(['x'], 'video.mp4')
    Object.defineProperty(big, 'size', { value: MAX_FILE_BYTES + 1 })
    expect(fileProblem(big)).toBe('"video.mp4" passa de 50 MB.')
  })

  it('reconhece o tipo pelo mime ou pela extensão', () => {
    expect(fileKind(material())).toBe('pdf')
    expect(fileKind(material({ mime_type: 'image/png' }))).toBe('imagem')
    expect(fileKind(material({ mime_type: null, storage_path: 'u/d/x.xlsx' }))).toBe('planilha')
    expect(fileKind(material({ mime_type: '', storage_path: 'u/d/x.pptx' }))).toBe('apresentacao')
    expect(fileKind(material({ mime_type: 'text/plain', storage_path: 'u/d/x.txt' }))).toBe(
      'documento',
    )
    expect(fileKind(material({ mime_type: 'application/zip', storage_path: 'u/d/x.zip' }))).toBe(
      'outro',
    )
  })

  it('detalhe do material', () => {
    expect(materialMeta(material())).toMatch(/^PDF · 2,4 MB · 21 de dez/)
    expect(
      materialMeta(
        material({ kind: 'link', url: 'https://www.react.dev/learn', storage_path: null }),
      ),
    ).toMatch(/^react\.dev · 21 de dez/)
  })
})

describe('links', () => {
  it('completa o https e recusa o que não é endereço', () => {
    expect(normalizeUrl('react.dev/learn')).toBe('https://react.dev/learn')
    expect(normalizeUrl(' http://exemplo.com ')).toBe('http://exemplo.com/')
    expect(normalizeUrl('javascript:alert(1)')).toBeNull()
    expect(normalizeUrl('ftp://x.com')).toBeNull()
    expect(normalizeUrl('não é link')).toBeNull()
    expect(normalizeUrl('localhost')).toBeNull()
    expect(normalizeUrl('')).toBeNull()
  })

  it('domínio sem www', () => {
    expect(hostOf('https://www.youtube.com/watch?v=1')).toBe('youtube.com')
  })

  it('valida o formulário', () => {
    expect(validateLink({ url: 'react.dev', title: '' })).toEqual({})
    expect(Object.keys(validateLink({ url: 'xx', title: 'a'.repeat(301) }))).toEqual([
      'url',
      'title',
    ])
  })
})
