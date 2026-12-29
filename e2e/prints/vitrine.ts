import type { Page } from '@playwright/test'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database, Json } from '../../src/lib/database.types.ts'

type Tables = Database['public']['Tables']

/** O "hoje" dos prints: uma quinta-feira de manhã, sempre a mesma. */
const NOW = new Date('2026-12-17T10:20:00-03:00')
export const TODAY = '2026-12-17'
const MONTH = '2026-12-01'
const YEAR = '2026-01-01'

const day = (offset: number) => {
  const date = new Date(`${TODAY}T12:00:00Z`)
  date.setUTCDate(date.getUTCDate() + offset)
  return date.toISOString().slice(0, 10)
}

export async function freezeClock(page: Page) {
  await page.clock.setFixedTime(NOW)
  // A hora da captura vem do banco, que não sabe do relógio parado.
  await page.route('**/rest/v1/inbox?**', async (route) => {
    if (route.request().method() !== 'GET') return route.fallback()
    const response = await route.fetch()
    const rows = (await response.json()) as object[]
    await route.fulfill({
      response,
      json: rows.map((row) => ({ ...row, created_at: NOW.toISOString() })),
    })
  })
}

const text = (value: string, ...marks: string[]) => ({
  type: 'text',
  text: value,
  ...(marks.length > 0 && { marks: marks.map((type) => ({ type })) }),
})
const p = (...content: Json[]) => ({ type: 'paragraph', content })
const h2 = (value: string) => ({ type: 'heading', attrs: { level: 2 }, content: [text(value)] })
const task = (value: string, checked: boolean) => ({
  type: 'taskItem',
  attrs: { checked },
  content: [p(text(value))],
})

/** Uma vida fictícia, só para os prints do README. Devolve os ids das telas de detalhe. */
export async function fillShowcase(db: SupabaseClient<Database>) {
  async function add<T extends keyof Tables & string>(
    table: T,
    ...rows: Tables[T]['Insert'][]
  ): Promise<string[]> {
    const { data, error } = await db
      .from(table as 'items')
      .insert(rows as never, { defaultToNull: false })
      .select('*')
    if (error) throw new Error(`${table}: ${error.message}`)
    return (data as { id: string }[]).map((r) => r.id)
  }

  const [water, walk, reading, english, standup, review, , , gym, sql] = await add(
    'items',
    { title: 'Beber água', kind: 'habito', area: 'saude', date: day(-40), rrule: 'FREQ=DAILY' },
    {
      title: 'Caminhar 30 minutos',
      kind: 'habito',
      area: 'saude',
      date: day(-40),
      rrule: 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR',
    },
    {
      title: 'Ler antes de dormir',
      kind: 'habito',
      area: 'biblioteca',
      date: day(-40),
      rrule: 'FREQ=DAILY',
    },
    {
      title: 'Praticar inglês',
      kind: 'habito',
      area: 'estudos',
      date: day(-40),
      rrule: 'FREQ=WEEKLY;BYDAY=MO,WE,FR',
    },
    { title: 'Responder a orientadora', area: 'estudos', date: TODAY, start_time: '09:00' },
    {
      title: 'Revisar o relatório de IHC',
      area: 'estudos',
      date: TODAY,
      start_time: '14:00',
      end_time: '15:30',
      is_priority: true,
    },
    {
      title: 'Aula de Banco de Dados',
      kind: 'evento',
      area: 'estudos',
      date: day(-3),
      start_time: '19:00',
      end_time: '20:40',
      rrule: 'FREQ=WEEKLY;BYDAY=MO,TH',
    },
    {
      title: 'Publicar a página inicial',
      area: 'projetos',
      date: TODAY,
      start_time: '16:30',
      is_priority: true,
    },
    {
      title: 'Treino de pernas',
      area: 'saude',
      date: day(-1),
      start_time: '18:00',
      end_time: '19:00',
    },
    { title: 'Lista de exercícios de SQL', area: 'estudos', date: day(-2), start_time: '15:00' },
    {
      title: 'Café com a Bia',
      kind: 'evento',
      date: day(1),
      start_time: '17:00',
      end_time: '18:00',
    },
    { title: 'Prova de Estrutura de Dados', area: 'estudos', date: day(1), start_time: '19:00' },
    { title: 'Feira orgânica', date: day(2), start_time: '09:30' },
    { title: 'Cinema em família', kind: 'evento', date: day(3), start_time: '16:00' },
    { title: 'Organizar as fotos da viagem' },
  )

  const done = (item: string, ...offsets: number[]) =>
    offsets.map((o) => ({ item_id: item, occurrence_date: day(o) }))
  await add(
    'item_completions',
    ...done(water, 0, -1, -2, -3, -4, -5, -6, -7, -8, -9, -10, -11, -12),
    ...done(walk, -1, -2, -3, -6, -7, -8),
    ...done(reading, -1, -3, -4, -5, -7, -8, -9),
    ...done(english, -1, -3, -6, -8, -10),
    ...done(standup, 0),
    ...done(gym, -1),
    ...done(sql, -2),
  )
  await add(
    'inbox',
    { content: 'Pesquisar cursos de extensão gratuitos', area: 'estudos' },
    { content: 'Ideia de presente para a Bia' },
  )

  const [database] = await add(
    'courses',
    {
      name: 'Banco de Dados',
      code: 'BD',
      color: '#CBD9CD',
      teacher: 'Prof. Andrade',
      schedule: 'Seg e Qui, 19h',
      term: '2026.2',
      position: 0,
    },
    {
      name: 'Interação Humano-Computador',
      code: 'IHC',
      color: '#E7C7CE',
      teacher: 'Profa. Lemos',
      schedule: 'Ter, 19h',
      term: '2026.2',
      position: 1,
    },
    {
      name: 'Estrutura de Dados',
      code: 'ED',
      color: '#F0E4BD',
      teacher: 'Prof. Nunes',
      schedule: 'Sex, 19h',
      term: '2026.2',
      position: 2,
    },
  )
  await add(
    'grades',
    { course_id: database, title: 'P1', score: 8.5 },
    { course_id: database, title: 'Trabalho', score: 9 },
    { course_id: database, title: 'P2' },
  )
  await add('course_deadlines', { course_id: database, item_id: review, kind: 'trabalho' })
  await add(
    'notebook_pages',
    {
      course_id: database,
      title: 'Aula 1: modelo relacional',
      tag: 'aula',
      page_date: day(-3),
      position: 0,
      content_text: 'Chaves',
      content: {
        type: 'doc',
        content: [
          h2('Chaves'),
          p(
            text('Uma '),
            text('chave primária', 'bold'),
            text(' identifica cada linha. A '),
            text('chave estrangeira', 'bold'),
            text(' liga uma tabela a outra.'),
          ),
          {
            type: 'codeBlock',
            content: [
              text(
                'create table livros (\n  id uuid primary key,\n  autora_id uuid references autoras (id)\n);',
              ),
            ],
          },
          h2('Para revisar'),
          {
            type: 'taskList',
            content: [
              task('Refazer o diagrama da biblioteca', true),
              task('Exercícios 4 a 9 da lista', false),
              task('Levar a dúvida sobre normalização', false),
            ],
          },
        ],
      },
    },
    {
      course_id: database,
      title: 'Resumo para a P2',
      tag: 'resumo',
      page_date: TODAY,
      position: 1,
    },
    {
      course_id: database,
      title: 'Projeto: biblioteca',
      tag: 'trabalho',
      page_date: day(-9),
      position: 2,
    },
  )

  const [account] = await add('bank_accounts', {
    name: 'Conta principal',
    starting_amount: 1200,
    starting_on: MONTH,
  })
  const out = (amount: number, description: string, category: string, offset: number) => ({
    kind: 'saida' as const,
    amount,
    description,
    category,
    occurred_on: day(offset),
    account_id: account,
  })
  await add(
    'transactions',
    {
      kind: 'entrada',
      amount: 3200,
      description: 'Salário',
      category: 'Salário',
      occurred_on: day(-12),
      account_id: account,
    },
    out(412.35, 'Mercado do mês', 'Mercado', -10),
    out(96.4, 'Feira', 'Mercado', -4),
    out(180, 'Passe de ônibus', 'Transporte', -11),
    out(74.9, 'Livro usado', 'Lazer', -6),
    out(58, 'Cinema', 'Lazer', -2),
  )
  await add(
    'budgets',
    { category: 'Mercado', monthly_limit: 700, position: 0 },
    { category: 'Transporte', monthly_limit: 220, position: 1 },
    { category: 'Lazer', monthly_limit: 250, position: 2 },
  )
  await add('savings_pots', { name: 'Emergência', starting_amount: 1500 })
  const [trip] = await add('financial_goals', {
    name: 'Viagem para o litoral',
    target_amount: 4000,
    starting_amount: 2600,
  })

  await add(
    'meals',
    { name: 'Café da manhã', at_time: '07:30', notes: 'Iogurte, aveia e frutas' },
    { name: 'Almoço', at_time: '12:30', notes: 'Arroz, feijão, legumes e frango' },
    { name: 'Jantar', at_time: '20:30', notes: 'Sopa de abóbora' },
  )
  await add('water_days', { day: TODAY, goal_ml: 2000, ml: 1000 })
  await add(
    'workout_exercises',
    { name: 'Agachamento', weekday: 4, target_sets: 3, target_reps: '12', position: 0 },
    { name: 'Prancha', weekday: 4, target_sets: 3, target_reps: '40 s', position: 1 },
  )
  await add(
    'skincare_steps',
    { name: 'Limpeza suave', routine: 'manha', position: 0 },
    { name: 'Protetor solar', routine: 'manha', position: 1 },
    { name: 'Hidratante', routine: 'noite', position: 0 },
  )

  const [portfolio] = await add(
    'projects',
    {
      name: 'Site de portfólio',
      status: 'em_andamento',
      description: 'Uma casa para os trabalhos da faculdade.',
      tags: ['web', 'design'],
      target_date: day(21),
      position: 0,
    },
    {
      name: 'Horta na varanda',
      status: 'ideia',
      description: 'Começar com manjericão e hortelã.',
      tags: ['casa'],
      position: 0,
    },
  )
  await add(
    'project_tasks',
    { project_id: portfolio, title: 'Escolher a paleta', done_on: day(-5), position: 0 },
    { project_id: portfolio, title: 'Escrever o texto sobre mim', done_on: day(-2), position: 1 },
    { project_id: portfolio, title: 'Publicar a página inicial', position: 2 },
  )

  const [current] = await add(
    'books',
    {
      title: 'A hora da estrela',
      author: 'Clarice Lispector',
      status: 'lendo',
      total_pages: 88,
      started_on: day(-6),
      color: '#E7C7CE',
    },
    {
      title: 'Dom Casmurro',
      author: 'Machado de Assis',
      status: 'lido',
      started_on: day(-30),
      finished_on: day(-12),
      rating: 5,
      color: '#CBD9CD',
    },
    {
      title: 'Quarto de despejo',
      author: 'Carolina Maria de Jesus',
      status: 'lido',
      started_on: day(-70),
      finished_on: day(-35),
      rating: 5,
      color: '#F0E4BD',
    },
    { title: 'Torto arado', author: 'Itamar Vieira Junior', color: '#E9DDF0' },
  )
  await add('reading_logs', { book_id: current, page: 52, read_on: day(-1) })

  await add(
    'goals',
    {
      period: 'ano',
      period_start: YEAR,
      title: 'Ler 3 livros',
      area: 'biblioteca',
      target_value: 3,
      unit: 'livros',
      source: 'leitura',
    },
    {
      period: 'ano',
      period_start: YEAR,
      title: 'Guardar para a viagem',
      area: 'financeiro',
      source: 'financeiro',
      financial_goal_id: trip,
    },
    {
      period: 'mes',
      period_start: MONTH,
      title: 'Caminhar 15 vezes',
      area: 'saude',
      target_value: 15,
      unit: 'vezes',
      source: 'habito',
      habit_item_id: walk,
    },
    {
      period: 'mes',
      period_start: MONTH,
      title: 'Terminar o curso de acessibilidade',
      area: 'estudos',
      achieved_on: day(-4),
    },
  )

  return { database }
}
