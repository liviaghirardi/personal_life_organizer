import type { Database } from '../../lib/database.types'

type Tables = Database['public']['Tables']
export type TableName = keyof Tables
type ColumnName = { [T in TableName]: keyof Tables[T]['Row'] }[TableName]
export type Row = Record<string, unknown>
export type TableData = Partial<Record<TableName, Row[]>>

export const MODULES = [
  { id: 'agenda', label: 'Agenda, hábitos e revisão semanal' },
  { id: 'estudos', label: 'Estudos' },
  { id: 'carreira', label: 'Carreira' },
  { id: 'financeiro', label: 'Financeiro' },
  { id: 'saude', label: 'Saúde e autocuidado' },
  { id: 'compras', label: 'Lista de compras' },
  { id: 'projetos', label: 'Projetos pessoais' },
  { id: 'biblioteca', label: 'Biblioteca' },
  { id: 'metas', label: 'Metas e objetivos' },
  { id: 'diario', label: 'Diário pessoal' },
] as const
export type ModuleId = (typeof MODULES)[number]['id']

type TableInfo<T extends TableName> = {
  /** null: só no JSON. */
  module: ModuleId | null
  /** Nome da planilha. */
  file: string
  /** Chave primária: ordena as páginas da leitura. */
  key: (keyof Tables[T]['Row'] & string)[]
  /** Colunas internas que não ajudam numa planilha. */
  hide?: (keyof Tables[T]['Row'] & string)[]
}

/** Toda tabela precisa estar aqui: uma nova sem entrada não passa no typecheck. */
export const TABLES: { [T in TableName]: TableInfo<T> } = {
  profiles: { module: null, file: 'perfil', key: ['id'] },

  items: { module: 'agenda', file: 'itens', key: ['id'] },
  item_completions: { module: 'agenda', file: 'itens-concluidos', key: ['id'] },
  inbox: { module: 'agenda', file: 'caixa-de-entrada', key: ['id'] },
  weekly_reviews: { module: 'agenda', file: 'revisoes-semanais', key: ['id'] },
  weekly_review_reminders: {
    module: 'agenda',
    file: 'lembrete-da-revisao-semanal',
    key: ['user_id'],
  },

  // Cópias do que está no Google.
  google_calendars: { module: null, file: 'google-agendas', key: ['user_id', 'calendar_id'] },
  google_calendar_events: {
    module: null,
    file: 'google-compromissos',
    key: ['user_id', 'calendar_id', 'event_id'],
  },

  contests: { module: 'estudos', file: 'concursos', key: ['id'] },
  contest_subjects: { module: 'estudos', file: 'concursos-materias', key: ['id'] },
  contest_topics: { module: 'estudos', file: 'concursos-topicos', key: ['id'] },
  contest_days_off: { module: 'estudos', file: 'concursos-folgas', key: ['id'] },
  topic_reviews: { module: 'estudos', file: 'concursos-revisoes', key: ['id'] },
  question_logs: { module: 'estudos', file: 'concursos-questoes', key: ['id'] },
  schedule_adjustments: {
    module: 'estudos',
    file: 'concursos-ajustes-do-cronograma',
    key: ['id'],
    hide: ['changes', 'params', 'seq'],
  },
  courses: { module: 'estudos', file: 'disciplinas', key: ['id'] },
  course_deadlines: { module: 'estudos', file: 'disciplinas-prazos', key: ['id'] },
  grades: { module: 'estudos', file: 'disciplinas-notas', key: ['id'] },
  materials: { module: 'estudos', file: 'disciplinas-materiais', key: ['id'] },
  // content é o formato do editor; content_text traz o mesmo texto, legível.
  notebook_pages: { module: 'estudos', file: 'caderno', key: ['id'], hide: ['content'] },
  practice_courses: { module: 'estudos', file: 'pratica-cursos', key: ['id'] },
  practice_logs: { module: 'estudos', file: 'pratica-registros', key: ['id'] },

  career_courses: { module: 'carreira', file: 'cursos', key: ['id'] },
  career_feedbacks: { module: 'carreira', file: 'feedbacks', key: ['id'] },
  career_self_reviews: { module: 'carreira', file: 'autoavaliacoes', key: ['id'] },
  career_review_reminders: {
    module: 'carreira',
    file: 'lembrete-da-autoavaliacao',
    key: ['user_id'],
  },

  transactions: { module: 'financeiro', file: 'lancamentos', key: ['id'] },
  bank_accounts: { module: 'financeiro', file: 'contas-bancarias', key: ['id'] },
  account_transfers: { module: 'financeiro', file: 'transferencias', key: ['id'] },
  recurring_bills: { module: 'financeiro', file: 'contas-a-pagar', key: ['id'] },
  bill_plans: { module: 'financeiro', file: 'datas-previstas', key: ['id'] },
  credit_cards: { module: 'financeiro', file: 'cartoes', key: ['id'] },
  card_purchases: { module: 'financeiro', file: 'compras-no-cartao', key: ['id'] },
  savings_pots: { module: 'financeiro', file: 'cofrinhos', key: ['id'] },
  financial_goals: { module: 'financeiro', file: 'metas', key: ['id'] },
  budgets: { module: 'financeiro', file: 'orcamentos', key: ['id'] },
  wishlist_items: { module: 'financeiro', file: 'lista-de-desejos', key: ['id'] },

  diet_settings: { module: 'saude', file: 'meta-de-agua', key: ['user_id'] },
  water_days: { module: 'saude', file: 'agua', key: ['user_id', 'day'] },
  meals: { module: 'saude', file: 'refeicoes', key: ['id'] },
  meal_checks: { module: 'saude', file: 'refeicoes-feitas', key: ['meal_id', 'day'] },
  workout_exercises: { module: 'saude', file: 'treino-exercicios', key: ['id'] },
  workout_sets: { module: 'saude', file: 'treino-series', key: ['id'] },
  doctors: { module: 'saude', file: 'medicos', key: ['id'] },
  appointments: { module: 'saude', file: 'consultas', key: ['id'] },
  skincare_products: { module: 'saude', file: 'skincare-produtos', key: ['id'] },
  skincare_steps: { module: 'saude', file: 'skincare-rotina', key: ['id'] },
  skincare_checks: { module: 'saude', file: 'skincare-feitos', key: ['step_id', 'day'] },

  shopping_items: { module: 'compras', file: 'lista-de-compras', key: ['id'] },

  projects: { module: 'projetos', file: 'projetos', key: ['id'] },
  project_tasks: { module: 'projetos', file: 'projetos-tarefas', key: ['id'] },
  books: { module: 'biblioteca', file: 'livros', key: ['id'] },
  reading_logs: { module: 'biblioteca', file: 'leituras', key: ['id'] },
  goals: { module: 'metas', file: 'metas', key: ['id'] },
  goal_checkins: { module: 'metas', file: 'metas-check-ins', key: ['id'] },
  journal_entries: { module: 'diario', file: 'diario', key: ['id'], hide: ['content'] },
}

export const TABLE_NAMES = Object.keys(TABLES) as TableName[]

/** Nas planilhas, o id vira o nome do que ele aponta. */
type Ref = { [T in TableName]: { table: T; label: keyof Tables[T]['Row'] & string } }[TableName]
const REFS: Partial<Record<ColumnName, Ref>> = {
  account_id: { table: 'bank_accounts', label: 'name' },
  from_account_id: { table: 'bank_accounts', label: 'name' },
  to_account_id: { table: 'bank_accounts', label: 'name' },
  bill_id: { table: 'recurring_bills', label: 'name' },
  book_id: { table: 'books', label: 'title' },
  card_id: { table: 'credit_cards', label: 'name' },
  contest_id: { table: 'contests', label: 'name' },
  course_id: { table: 'courses', label: 'name' },
  doctor_id: { table: 'doctors', label: 'specialty' },
  exercise_id: { table: 'workout_exercises', label: 'name' },
  financial_goal_id: { table: 'financial_goals', label: 'name' },
  goal_id: { table: 'financial_goals', label: 'name' },
  habit_item_id: { table: 'items', label: 'title' },
  item_id: { table: 'items', label: 'title' },
  meal_id: { table: 'meals', label: 'name' },
  parent_id: { table: 'goals', label: 'title' },
  pot_id: { table: 'savings_pots', label: 'name' },
  product_id: { table: 'skincare_products', label: 'name' },
  project_id: { table: 'projects', label: 'name' },
  return_item_id: { table: 'items', label: 'title' },
  skincare_product_id: { table: 'skincare_products', label: 'name' },
  step_id: { table: 'skincare_steps', label: 'name' },
  study_item_id: { table: 'items', label: 'title' },
  subject_id: { table: 'contest_subjects', label: 'name' },
  topic_id: { table: 'contest_topics', label: 'title' },
  transaction_id: { table: 'transactions', label: 'description' },
}

function refOf(table: TableName, column: string): Ref | undefined {
  if (table === 'practice_logs' && column === 'course_id') {
    return { table: 'practice_courses', label: 'name' }
  }
  if (table === 'goal_checkins' && column === 'goal_id') return { table: 'goals', label: 'title' }
  return REFS[column as ColumnName]
}

const HIDDEN = new Set(['id', 'user_id', 'position', 'color'])

/** Títulos das colunas; uma coluna nova sem título não passa no typecheck. */
const COLUMNS: Record<ColumnName, string> = {
  account_id: 'Conta bancária',
  achieved_at: 'Alcançada em',
  achieved_on: 'Alcançada em',
  amount: 'Valor',
  archived_at: 'Arquivado em',
  area: 'Área',
  at_time: 'Horário',
  author: 'De quem',
  avatar_path: 'Foto enviada',
  avatar_url: 'Foto',
  bill_due_on: 'Vencimento pago',
  bill_id: 'Conta a pagar',
  board: 'Banca',
  book_id: 'Livro',
  brand: 'Marca',
  calendar_id: 'Agenda do Google',
  card_id: 'Cartão',
  category: 'Categoria',
  certificate_name: 'Certificado',
  certificate_path: 'Arquivo do certificado',
  changes: 'Mudanças',
  checked_at: 'Comprado em',
  checked_on: 'Data',
  closing_day: 'Dia do fechamento',
  code: 'Código',
  color: 'Cor',
  completed_at: 'Concluído em',
  completed_on: 'Concluído em',
  contact: 'Contato',
  content: 'Conteúdo',
  content_text: 'Texto',
  contest_id: 'Concurso',
  correct: 'Acertos',
  course_id: 'Curso ou disciplina',
  created_at: 'Criado em',
  date: 'Data',
  day: 'Dia',
  description: 'Descrição',
  display_name: 'Nome',
  doctor_id: 'Especialidade',
  doctor_name: 'Médico(a)',
  done_on: 'Feito em',
  due_day: 'Dia do vencimento',
  due_on: 'Vencimento',
  end_time: 'Fim',
  ends_on: 'Último dia',
  entry_date: 'Data',
  event_id: 'Compromisso no Google',
  exam_date: 'Data da prova',
  exercise_id: 'Exercício na ficha',
  exercise_name: 'Exercício',
  expires_on: 'Validade',
  extra_reminder_minutes: 'Outros lembretes (min antes)',
  financial_goal_id: 'Meta financeira',
  finished_on: 'Terminou em',
  first_invoice: 'Primeira fatura',
  from_account_id: 'Sai de',
  glass_ml: 'Copo (ml)',
  goal: 'Meta',
  goal_id: 'Meta',
  goal_ml: 'Meta (ml)',
  goal_unit: 'Unidade da meta',
  graded_on: 'Data da nota',
  habit_item_id: 'Hábito',
  hours: 'Horas',
  id: 'Id',
  installments: 'Parcelas',
  institution: 'Instituição',
  interval_days: 'Intervalo (dias)',
  interval_months: 'Intervalo (meses)',
  is_default: 'Principal',
  is_important: 'Momento importante',
  is_priority: 'Prioridade',
  is_reserve: 'Reserva',
  item_id: 'Item na agenda',
  kind: 'Tipo',
  last_invoice: 'Última fatura',
  learnings: 'Aprendizados',
  lessons: 'Aulas',
  link: 'Link',
  load_kg: 'Carga (kg)',
  logged_on: 'Data',
  meal_id: 'Refeição',
  mime_type: 'Formato',
  minutes: 'Minutos',
  ml: 'Bebido (ml)',
  mode: 'Modo',
  month: 'Mês',
  monthly_limit: 'Limite do mês',
  name: 'Nome',
  note: 'Observação',
  notes: 'Observações',
  notice_url: 'Link do edital',
  notify_daily_summary: 'Resumo do dia',
  notify_reminders: 'Lembretes',
  occurred_on: 'Data',
  occurrence_date: 'Dia',
  on_date: 'Data',
  opened_on: 'Aberto em',
  organization: 'Órgão',
  page: 'Página',
  page_date: 'Data',
  pao_months: 'Dura aberto (meses)',
  params: 'Opções',
  parent_id: 'Meta do ano',
  passing_grade: 'Média para passar',
  percent: 'Porcentagem',
  period: 'Período',
  period_start: 'Início do período',
  planned_on: 'Pagar em',
  platform: 'Plataforma',
  position: 'Posição',
  pot_id: 'Cofrinho',
  practiced_on: 'Data',
  price: 'Preço',
  priorities: 'Prioridades',
  priority: 'Prioridade',
  product_id: 'Produto',
  progress: 'Progresso (%)',
  project_id: 'Projeto',
  purchased_at: 'Comprado em',
  purchased_on: 'Data da compra',
  quantity: 'Quantidade',
  rating: 'Nota',
  read_on: 'Data',
  received_on: 'Recebido em',
  remind_at: 'Lembrar em',
  reminder_minutes: 'Lembrete (min antes)',
  reps: 'Repetições',
  return_item_id: 'Retorno na agenda',
  role: 'Cargo',
  routine: 'Rotina',
  rrule: 'Repetição',
  running_low: 'Acabando',
  saved_amount: 'Já guardado',
  schedule: 'Horários',
  score: 'Nota',
  search: 'Busca',
  seq: 'Ordem',
  size_bytes: 'Tamanho (bytes)',
  skincare_product_id: 'Produto de skincare',
  source: 'Origem',
  specialty: 'Especialidade',
  start_time: 'Início',
  started_on: 'Começou em',
  starting_amount: 'Valor inicial',
  starting_on: 'Valor inicial em',
  starts_on: 'Primeiro dia',
  status: 'Situação',
  step_id: 'Passo',
  storage_path: 'Arquivo',
  studied_on: 'Estudado em',
  study_item_id: 'Estudo na agenda',
  study_minutes: 'Minutos de estudo por dia (de segunda a domingo)',
  subject_id: 'Matéria',
  tag: 'Marcador',
  tags: 'Marcadores',
  target_amount: 'Valor da meta',
  target_date: 'Prazo',
  target_reps: 'Repetições previstas',
  target_sets: 'Séries previstas',
  target_value: 'Quanto quer alcançar',
  teacher: 'Professor(a)',
  term: 'Período',
  theme: 'Tema',
  title: 'Título',
  to_account_id: 'Entra em',
  to_improve: 'A melhorar',
  topic_id: 'Tópico',
  topic_minutes: 'Minutos por tópico',
  total_pages: 'Páginas',
  transaction_id: 'Lançamento',
  undone_at: 'Desfeito em',
  unit: 'Unidade',
  updated_at: 'Alterado em',
  url: 'Link',
  user_id: 'Usuário',
  value: 'Alcançado até aqui',
  visible: 'Aparece no LUNÉ',
  water_goal_ml: 'Meta de água (ml)',
  week_start: 'Semana de',
  weekday: 'Dia da semana (0 = segunda)',
  weekly_goal: 'Meta da semana',
  weight: 'Peso',
  went_well: 'O que foi bem',
  wrong: 'Erros',
}

export const tablesOf = (module: ModuleId) => TABLE_NAMES.filter((t) => TABLES[t].module === module)

const visible = (table: TableName, column: string) =>
  !HIDDEN.has(column) && !(TABLES[table].hide as string[] | undefined)?.includes(column)

/** Tabelas de outros módulos que dão nome aos ids das planilhas. */
export function lookupsOf(data: TableData): TableName[] {
  const found = new Set<TableName>()
  for (const [table, rows] of Object.entries(data) as [TableName, Row[]][]) {
    for (const column of Object.keys(rows[0] ?? {})) {
      const ref = refOf(table, column)
      if (ref && !data[ref.table]) found.add(ref.table)
    }
  }
  return [...found]
}

const TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/
const pad = (n: number) => String(n).padStart(2, '0')

function cell(value: unknown): string {
  if (value === null || value === undefined) return ''
  if (typeof value === 'boolean') return value ? 'Sim' : 'Não'
  // Vírgula nos decimais, como o Excel e o Planilhas em português esperam.
  if (typeof value === 'number') return String(value).replace('.', ',')
  if (Array.isArray(value)) return cell(value.map(String).join(', '))
  const text = typeof value === 'string' ? value : JSON.stringify(value)
  if (TIMESTAMP.test(text)) {
    const d = new Date(text)
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
  }
  // Um texto começando assim (vindo de um extrato, por exemplo) rodaria como fórmula.
  return quote(/^[=+\-@\t\r]/.test(text) ? `'${text}` : text)
}

const quote = (text: string) => (/[";\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text)

/** Uma tabela em CSV, com `;` e a marca que faz o Excel ler os acentos. */
export function toCsv(table: TableName, data: TableData): string {
  const rows = data[table] ?? []
  const columns = Object.keys(rows[0] ?? {}).filter((c) => visible(table, c))
  const readers = columns.map((column) => {
    const ref = refOf(table, column)
    if (!ref) return (row: Row) => cell(row[column])
    const names = new Map((data[ref.table] ?? []).map((r) => [r.id, r[ref.label]]))
    return (row: Row) => cell(names.get(row[column]))
  })
  const lines = [
    columns.map((c) => COLUMNS[c as ColumnName] ?? c).join(';'),
    ...rows.map((row) => readers.map((read) => read(row)).join(';')),
  ]
  return `\uFEFF${lines.join('\r\n')}\r\n`
}

/** As planilhas do módulo; tabelas sem nada ficam de fora. */
export function moduleFiles(module: ModuleId, data: TableData) {
  return tablesOf(module)
    .filter((t) => (data[t] ?? []).length > 0)
    .map((t) => ({ name: `${TABLES[t].file}.csv`, text: toCsv(t, data) }))
}

export function toJson(data: TableData, now = new Date()): string {
  return JSON.stringify(
    { app: 'LUNÉ', version: 1, exported_at: now.toISOString(), tables: data },
    null,
    2,
  )
}
