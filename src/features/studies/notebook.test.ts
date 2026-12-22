import {
  filterSlashCommands,
  highlightParts,
  movePage,
  pageMeta,
  pageTitle,
  resultsLabel,
} from './notebook'

describe('movePage', () => {
  const pages = [
    { id: 'a', position: 0 },
    { id: 'b', position: 1 },
    { id: 'c', position: 2 },
  ]

  it('sobe uma página e grava só as duas que trocaram', () => {
    const { order, changes } = movePage(pages, 'c', -1)
    expect(order.map((p) => p.id)).toEqual(['a', 'c', 'b'])
    expect(changes).toEqual([
      { id: 'c', position: 1 },
      { id: 'b', position: 2 },
    ])
  })

  it('não sai da lista nas pontas', () => {
    expect(movePage(pages, 'a', -1).changes).toEqual([])
    expect(movePage(pages, 'c', 1).changes).toEqual([])
    expect(movePage(pages, 'x', 1).changes).toEqual([])
  })

  it('arruma posições repetidas ao mover', () => {
    const messy = [
      { id: 'a', position: 0 },
      { id: 'b', position: 0 },
      { id: 'c', position: 5 },
    ]
    const { order, changes } = movePage(messy, 'a', 1)
    expect(order).toEqual([
      { id: 'b', position: 0 },
      { id: 'a', position: 1 },
      { id: 'c', position: 2 },
    ])
    expect(changes).toEqual([
      { id: 'a', position: 1 },
      { id: 'c', position: 2 },
    ])
  })
})

describe('textos da página', () => {
  it('mostra data curta e etiqueta', () => {
    expect(pageMeta('2026-12-10', 'aula')).toBe('10 dez · Aula')
    expect(pageMeta('2027-03-01', null)).toBe('1 mar')
  })

  it('página sem nome vira "Sem título"', () => {
    expect(pageTitle('  ')).toBe('Sem título')
    expect(pageTitle('Hooks')).toBe('Hooks')
  })
})

describe('filterSlashCommands', () => {
  it('sem nada digitado, mostra tudo', () => {
    expect(filterSlashCommands('')).toHaveLength(9)
  })

  it('acha pelo nome ou por palavra parecida, sem ligar para acentos', () => {
    expect(filterSlashCommands('tit').map((c) => c.id)).toEqual(['titulo', 'subtitulo'])
    expect(filterSlashCommands('codigo').map((c) => c.id)).toEqual(['codigo'])
    expect(filterSlashCommands('TODO').map((c) => c.id)).toEqual(['checklist'])
    expect(filterSlashCommands('xyz')).toEqual([])
  })
})

describe('busca', () => {
  it('marca os termos achados sem virar HTML', () => {
    expect(highlightParts('O ⟦useState⟧ guarda <b>valor</b> e ⟦use⟧')).toEqual([
      { text: 'O ', hit: false },
      { text: 'useState', hit: true },
      { text: ' guarda <b>valor</b> e ', hit: false },
      { text: 'use', hit: true },
    ])
    expect(highlightParts('')).toEqual([])
  })

  it('conta os resultados', () => {
    expect(resultsLabel(0)).toBe('Nada encontrado')
    expect(resultsLabel(1)).toBe('1 página encontrada')
    expect(resultsLabel(4)).toBe('4 páginas encontradas')
  })
})
