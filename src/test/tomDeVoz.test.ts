/** Palavras de cobrança que não entram em texto da tela (docs/design/tom-de-voz.md). */
const BLAME =
  /\bAtras(?:ad[oa]s?|o|ou)\b|\batrasad[oa]s? há\b|\b[Vv]ocê (?:não (?:fez|concluiu|cumpriu|terminou)|esqueceu|falhou|deveria|perdeu)\b/

const sources = import.meta.glob<string>(
  ['../**/*.{ts,tsx}', '../../supabase/functions/**/*.ts', '!../**/*.test.{ts,tsx}'],
  { query: '?raw', import: 'default', eager: true },
)

const withoutComments = (code: string) =>
  code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')

describe('tom de voz', () => {
  it('reconhece as frases que cobram', () => {
    for (const text of ['Atrasado há 7 dias', 'Você esqueceu de pagar', 'você não concluiu'])
      expect(text).toMatch(BLAME)
    for (const text of ['Era 06/03', 'Ficou para trás', 'Em aberto'])
      expect(text).not.toMatch(BLAME)
  })

  it('nenhum texto do app cobra ou conta atraso', () => {
    expect(Object.keys(sources).length).toBeGreaterThan(100)
    const found = Object.entries(sources).flatMap(([file, code]) => {
      const hit = withoutComments(code).match(BLAME)
      return hit ? [`${file}: ${hit[0]}`] : []
    })
    expect(found).toEqual([])
  })
})
