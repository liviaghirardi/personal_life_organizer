import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '../src/lib/database.types.ts'
import { localSupabase } from './supabase.ts'

type Tables = Database['public']['Tables']

const iso = (date: Date) => date.toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' })
export const day = (offset: number) => iso(new Date(Date.now() + offset * 86_400_000))

/** Faz o papel da Edge Function: guarda agendas e compromissos do Google. */
export async function fillGoogle(db: SupabaseClient<Database>) {
  const { url, secretKey } = localSupabase()
  const admin = createClient<Database>(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data } = await db.auth.getUser()
  const p_user_id = data.user!.id
  const today = day(0)
  const event = (event_id: string, title: string, start: string | null, end: string | null) => ({
    event_id,
    title,
    starts_on: today,
    start_time: start,
    ends_on: today,
    end_time: end,
    link: `https://www.google.com/calendar/event?eid=${event_id}`,
  })
  for (const { error } of [
    await admin.rpc('google_connect', {
      p_user_id,
      p_refresh_token: 'teste',
      p_time_zone: 'America/Sao_Paulo',
      p_can_read: true,
    }),
    await admin.rpc('google_save_calendars', {
      p_user_id,
      p_calendars: [
        { id: 'familia', name: 'Família e compromissos de fim de semana', color: '#f83a22' },
        { id: 'feriados', name: 'Feriados no Brasil', color: null },
      ],
    }),
    await admin.rpc('google_replace_events', {
      p_user_id,
      p_calendar_id: 'familia',
      p_events: [
        event('1', 'Almoço de família na casa da vó', '12:00', '14:00'),
        event('2', 'Reunião de condomínio extraordinária', '14:30', '15:00'),
      ],
    }),
    await admin.rpc('google_replace_events', {
      p_user_id,
      p_calendar_id: 'feriados',
      p_events: [event('3', 'Confraternização Universal', null, null)],
    }),
    await admin.rpc('google_finish_read', { p_user_id, p_outcome: 'done' }),
  ])
    if (error) throw new Error(`Google: ${error.message}`)
}

/**
 * Preenche todos os módulos com um pouco de tudo, com nomes compridos de
 * propósito: são eles que estouram a largura no celular. Devolve as telas a
 * visitar, inclusive as de detalhe.
 */
export async function fillEverything(db: SupabaseClient<Database>): Promise<string[]> {
  await fillGoogle(db)
  const today = day(0)
  const month = `${today.slice(0, 7)}-01`
  const year = `${today.slice(0, 4)}-01-01`

  async function add<T extends keyof Tables & string>(
    table: T,
    ...rows: Tables[T]['Insert'][]
  ): Promise<string[]> {
    // Cada tabela tem seu formato; o tipo dos argumentos já garante o certo.
    const { data, error } = await db
      .from(table as 'items')
      .insert(rows as never, { defaultToNull: false })
      .select('*')
    if (error) throw new Error(`${table}: ${error.message}`)
    return (data as { id: string }[]).map((r) => r.id)
  }

  const [task, habit, billItem] = await add(
    'items',
    {
      title: 'Entregar o trabalho de Interação Humano-Computador com o relatório completo',
      area: 'estudos',
      date: today,
      start_time: '14:00',
      end_time: '15:30',
      is_priority: true,
    },
    { title: 'Beber água', kind: 'habito', area: 'saude', date: day(-10), rrule: 'FREQ=DAILY' },
    {
      title: 'Internet',
      area: 'financeiro',
      date: `${today.slice(0, 7)}-10`,
      rrule: 'FREQ=MONTHLY',
    },
    { title: 'Aula de Banco de Dados', kind: 'evento', date: today, start_time: '19:00' },
    { title: 'Ligar para a dentista', kind: 'lembrete', date: today, start_time: '09:00' },
    { title: 'Organizar as fotos' },
    { title: 'Tarefa que ficou para trás', date: day(-2) },
  )
  await add(
    'item_completions',
    { item_id: habit, occurrence_date: today },
    { item_id: habit, occurrence_date: day(-1) },
  )
  await add('inbox', { content: 'Pesquisar cursos de extensão gratuitos', area: 'estudos' })

  const [course] = await add('courses', {
    name: 'Desenvolvimento de Interfaces e Frameworks Front-end',
    code: 'DIFF',
    teacher: 'Prof. Andrade',
    schedule: 'Seg e Qua, 19h',
    term: '2027.1',
  })
  await add(
    'grades',
    { course_id: course, title: 'P1', score: 8.5 },
    { course_id: course, title: 'P2' },
  )
  await add('course_deadlines', { course_id: course, item_id: task, kind: 'trabalho' })
  await add('notebook_pages', {
    course_id: course,
    title: 'Aula 1: componentes e propriedades',
    tag: 'aula',
    content_text: 'Componentes',
    content: {
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Componentes' }] },
        { type: 'paragraph', content: [{ type: 'text', text: 'Um texto de aula.' }] },
        { type: 'codeBlock', content: [{ type: 'text', text: 'const x = 1' }] },
      ],
    },
  })
  await add('materials', {
    course_id: course,
    kind: 'link',
    title: 'Documentação do React',
    url: 'https://react.dev',
  })

  const [contest] = await add('contests', {
    name: 'Tribunal Regional do Trabalho da 2ª Região',
    board: 'FCC',
    role: 'Analista de TI',
    exam_date: day(60),
  })
  const [subject] = await add('contest_subjects', { contest_id: contest, name: 'Português' })
  await add(
    'contest_topics',
    { subject_id: subject, title: 'Concordância verbal e nominal' },
    { subject_id: subject, title: 'Crase', studied_on: day(-1) },
  )
  await add('question_logs', { subject_id: subject, correct: 14, wrong: 6 })

  const [practice] = await add('practice_courses', {
    name: 'Inglês',
    kind: 'idioma',
    platform: 'Duolingo',
    weekly_goal: 90,
  })
  await add('practice_logs', { course_id: practice, minutes: 25 })
  await add('career_feedbacks', { author: 'Gestora', content: 'Ótima apresentação para o time.' })
  await add('career_self_reviews', { month, went_well: 'Entreguei o projeto no prazo.' })
  await add('career_courses', { name: 'Acessibilidade na Web', institution: 'W3C', progress: 40 })

  const [account] = await add('bank_accounts', { name: 'Nubank', starting_amount: 1200 })
  const [card] = await add('credit_cards', { name: 'Cartão roxo', closing_day: 5 })
  await add('card_purchases', {
    card_id: card,
    description: 'Notebook',
    amount: 3600,
    installments: 12,
    first_invoice: month,
  })
  await add('recurring_bills', { item_id: billItem, name: 'Internet', amount: 99.9, due_day: 10 })
  await add(
    'transactions',
    {
      kind: 'entrada',
      amount: 3500,
      description: 'Salário',
      category: 'Salário',
      account_id: account,
    },
    { kind: 'saida', amount: 182.35, description: 'Mercado do mês', category: 'Mercado' },
  )
  await add('budgets', { category: 'Mercado', monthly_limit: 200 })
  await add('savings_pots', { name: 'Emergência', starting_amount: 500 })
  const [saving] = await add('financial_goals', {
    name: 'Viagem',
    target_amount: 5000,
    starting_amount: 900,
  })
  await add('wishlist_items', {
    name: 'Fone com cancelamento de ruído',
    price: 899,
    priority: 'alta',
  })

  await add('meals', { name: 'Café da manhã', at_time: '07:30', notes: 'Iogurte e frutas' })
  await add('water_days', { day: today, goal_ml: 2000, ml: 750 })
  const [exercise] = await add('workout_exercises', {
    name: 'Agachamento',
    weekday: new Date(`${today}T12:00:00Z`).getUTCDay() || 7,
    target_sets: 3,
    target_reps: '12',
  })
  await add('workout_sets', {
    exercise_id: exercise,
    exercise_name: 'Agachamento',
    reps: 12,
    load_kg: 20,
  })
  const [product] = await add('skincare_products', {
    name: 'Protetor solar',
    opened_on: day(-30),
    pao_months: 6,
    running_low: true,
  })
  await add('skincare_steps', { name: 'Protetor', routine: 'manha', product_id: product })
  const [doctor] = await add('doctors', { specialty: 'Dermatologista', doctor_name: 'Dra. Paula' })
  await add('appointments', { doctor_id: doctor, on_date: day(-20), notes: 'Tudo certo.' })
  await add(
    'shopping_items',
    { name: 'Aveia', quantity: '500 g', category: 'Mercado' },
    { name: 'Sabonete' },
  )

  const [project] = await add('projects', {
    name: 'Portfólio de projetos pessoais e acadêmicos',
    status: 'em_andamento',
    description: 'Site com os trabalhos da faculdade.',
    tags: ['web', 'design'],
    target_date: day(30),
  })
  await add(
    'project_tasks',
    { project_id: project, title: 'Escolher a paleta' },
    { project_id: project, title: 'Publicar', done_on: today },
  )
  const [book] = await add(
    'books',
    {
      title: 'A hora da estrela',
      author: 'Clarice Lispector',
      status: 'lendo',
      total_pages: 88,
      started_on: day(-5),
    },
    { title: 'Dom Casmurro', status: 'lido', finished_on: day(-15), rating: 5 },
    { title: 'Torto arado' },
  )
  await add('reading_logs', { book_id: book, page: 40, note: 'Macabéa.' })
  const [goal] = await add(
    'goals',
    {
      period: 'ano',
      period_start: year,
      title: 'Ler 12 livros',
      target_value: 12,
      unit: 'livros',
      source: 'leitura',
    },
    {
      period: 'mes',
      period_start: month,
      title: 'Caminhar 20 vezes',
      target_value: 20,
      unit: 'vezes',
    },
    {
      period: 'ano',
      period_start: year,
      title: 'Guardar para a viagem',
      source: 'financeiro',
      financial_goal_id: saving,
    },
    { period: 'mes', period_start: month, title: 'Terminar o curso', achieved_on: today },
  )
  await add('goal_checkins', { goal_id: goal, note: 'Comecei bem.' })
  await add('journal_entries', {
    title: 'Um dia bom',
    is_important: true,
    tags: ['família'],
    content_text: 'Passeio no parque.',
    content: {
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Passeio no parque.' }] }],
    },
  })
  await add('weekly_reviews', {
    week_start: day(-7 - ((new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7)),
    learnings: 'Descansar também conta.',
  })

  return [
    '/',
    '/agenda',
    `/agenda?mes=${today.slice(0, 7)}`,
    '/estudos',
    '/estudos?aba=concursos',
    '/estudos/cronograma',
    '/estudos?aba=cursos',
    '/estudos?aba=profissional',
    `/estudos/disciplinas/${course}`,
    `/estudos/disciplinas/${course}?aba=notas`,
    `/estudos/disciplinas/${course}?aba=materiais`,
    `/estudos/concursos/${contest}`,
    '/financeiro',
    '/financeiro?ver=planos',
    '/financeiro/bancos',
    '/financeiro/cartoes',
    '/financeiro/contas',
    '/financeiro/lancamentos',
    '/saude',
    '/projetos',
    `/projetos/${project}`,
    '/biblioteca',
    `/biblioteca/${book}`,
    '/metas',
    `/metas/${goal}`,
    '/metas/conquistas',
    '/diario',
    '/habitos',
    '/revisao',
    '/compras',
    '/caixa-de-entrada',
    '/configuracoes',
    '/mais',
    '/nao-existe',
    '/ui',
  ]
}
