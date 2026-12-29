import type { Database } from './database.types.ts'

type PublicSchema = Database['public']
type Table<T extends keyof PublicSchema['Tables']> = PublicSchema['Tables'][T]

/** Áreas do LUNÉ onde um item pode morar (enum item_area). */
export type ItemArea = PublicSchema['Enums']['item_area']
/** tarefa, evento, lembrete ou hábito (enum item_kind). */
export type ItemKind = PublicSchema['Enums']['item_kind']

export type Item = Table<'items'>['Row']
export type NewItem = Table<'items'>['Insert']
export type ItemChanges = Table<'items'>['Update']

export type ItemCompletion = Table<'item_completions'>['Row']

export type InboxEntry = Table<'inbox'>['Row']
export type NewInboxEntry = Table<'inbox'>['Insert']

export type Profile = Table<'profiles'>['Row']
export type ProfileChanges = Omit<Table<'profiles'>['Update'], 'id'>

// Estudos para concursos
export type Contest = Table<'contests'>['Row']
export type NewContest = Table<'contests'>['Insert']
export type ContestChanges = Table<'contests'>['Update']

export type ContestSubject = Table<'contest_subjects'>['Row']
export type NewContestSubject = Table<'contest_subjects'>['Insert']

export type ContestTopic = Table<'contest_topics'>['Row']
export type NewContestTopic = Table<'contest_topics'>['Insert']

export type TopicReview = Table<'topic_reviews'>['Row']

export type QuestionLog = Table<'question_logs'>['Row']
export type NewQuestionLog = Table<'question_logs'>['Insert']

export type ContestDayOff = Table<'contest_days_off'>['Row']
export type ScheduleAdjustment = Table<'schedule_adjustments'>['Row']

// Faculdade: disciplinas, notas, caderno e materiais
/** cursando, concluida ou trancada (enum course_status). */
export type CourseStatus = PublicSchema['Enums']['course_status']
/** aula, resumo ou trabalho (enum notebook_tag). */
export type NotebookTag = PublicSchema['Enums']['notebook_tag']
/** arquivo (no bucket materials) ou link (enum material_kind). */
export type MaterialKind = PublicSchema['Enums']['material_kind']

export type Course = Table<'courses'>['Row']
export type NewCourse = Table<'courses'>['Insert']
export type CourseChanges = Table<'courses'>['Update']

export type Grade = Table<'grades'>['Row']
export type NewGrade = Table<'grades'>['Insert']
export type GradeChanges = Table<'grades'>['Update']

export type NotebookPage = Table<'notebook_pages'>['Row']
export type NewNotebookPage = Table<'notebook_pages'>['Insert']
export type NotebookPageChanges = Table<'notebook_pages'>['Update']

export type Material = Table<'materials'>['Row']
export type NewMaterial = Table<'materials'>['Insert']

/** Bucket privado dos arquivos de materiais: "<user_id>/<course_id>/<arquivo>". */
export const MATERIALS_BUCKET = 'materials'

/** prova, trabalho ou outro (enum deadline_kind). */
export type DeadlineKind = PublicSchema['Enums']['deadline_kind']
export type CourseDeadline = Table<'course_deadlines'>['Row']

/** Página como aparece na lista (sem o documento, que é pesado). */
export type NotebookPageMeta = Pick<
  NotebookPage,
  'id' | 'course_id' | 'title' | 'tag' | 'page_date' | 'position' | 'updated_at'
>

/** idioma ou curso (enum practice_kind). */
export type PracticeKind = PublicSchema['Enums']['practice_kind']
/** minutos ou licoes (enum practice_goal_unit). */
export type PracticeGoalUnit = PublicSchema['Enums']['practice_goal_unit']

export type PracticeCourse = Table<'practice_courses'>['Row']
export type NewPracticeCourse = Table<'practice_courses'>['Insert']
export type PracticeCourseChanges = Table<'practice_courses'>['Update']

export type PracticeLog = Table<'practice_logs'>['Row']
export type NewPracticeLog = Table<'practice_logs'>['Insert']

// Financeiro: lançamentos, orçamento por categoria e metas
/** entrada ou saida (enum transaction_kind). */
export type TransactionKind = PublicSchema['Enums']['transaction_kind']

export type Transaction = Table<'transactions'>['Row']
export type NewTransaction = Table<'transactions'>['Insert']
export type TransactionChanges = Table<'transactions'>['Update']

/** Cofrinho: dinheiro separado, sem valor-alvo nem data. */
export type SavingsPot = Table<'savings_pots'>['Row']
export type NewSavingsPot = Table<'savings_pots'>['Insert']
export type SavingsPotChanges = Table<'savings_pots'>['Update']

export type GoogleCalendar = Table<'google_calendars'>['Row']
/** Compromisso lido do Google: só consulta. */
export type GoogleCalendarEvent = Table<'google_calendar_events'>['Row']

export type Budget = Table<'budgets'>['Row']
export type NewBudget = Table<'budgets'>['Insert']
export type BudgetChanges = Table<'budgets'>['Update']

export type FinancialGoal = Table<'financial_goals'>['Row']
export type NewFinancialGoal = Table<'financial_goals'>['Insert']
export type FinancialGoalChanges = Table<'financial_goals'>['Update']
export type CareerFeedback = Table<'career_feedbacks'>['Row']
export type NewCareerFeedback = Table<'career_feedbacks'>['Insert']
export type CareerFeedbackChanges = Table<'career_feedbacks'>['Update']
export type WeeklyReview = Table<'weekly_reviews'>['Row']
export type NewWeeklyReview = Table<'weekly_reviews'>['Insert']
export type CareerCourse = Table<'career_courses'>['Row']
export type NewCareerCourse = Table<'career_courses'>['Insert']
export type SelfReview = Table<'career_self_reviews'>['Row']
export type NewSelfReview = Table<'career_self_reviews'>['Insert']
export type SelfReviewChanges = Table<'career_self_reviews'>['Update']
export type WishlistItem = Table<'wishlist_items'>['Row']
export type NewWishlistItem = Table<'wishlist_items'>['Insert']
export type WishlistItemChanges = Table<'wishlist_items'>['Update']
export type WishlistPriority = PublicSchema['Enums']['wishlist_priority']

export type Meal = Table<'meals'>['Row']
export type NewMeal = Table<'meals'>['Insert']
export type MealChanges = Table<'meals'>['Update']
export type MealCheck = Table<'meal_checks'>['Row']
export type DietSettings = Table<'diet_settings'>['Row']
export type WaterDay = Table<'water_days'>['Row']

export type WorkoutExercise = Table<'workout_exercises'>['Row']
export type NewWorkoutExercise = Table<'workout_exercises'>['Insert']
export type WorkoutExerciseChanges = Table<'workout_exercises'>['Update']
export type WorkoutSet = Table<'workout_sets'>['Row']
export type NewWorkoutSet = Table<'workout_sets'>['Insert']

export type Doctor = Table<'doctors'>['Row']
export type NewDoctor = Table<'doctors'>['Insert']
export type DoctorChanges = Table<'doctors'>['Update']
export type Appointment = Table<'appointments'>['Row']
export type NewAppointment = Table<'appointments'>['Insert']
export type AppointmentChanges = Table<'appointments'>['Update']
/** Especialidade com as consultas dela. */
export type DoctorWithAppointments = Doctor & { appointments: Appointment[] }

export type SkincareProduct = Table<'skincare_products'>['Row']
export type NewSkincareProduct = Table<'skincare_products'>['Insert']
export type SkincareProductChanges = Table<'skincare_products'>['Update']
export type SkincareStep = Table<'skincare_steps'>['Row']
export type NewSkincareStep = Table<'skincare_steps'>['Insert']
export type SkincareStepChanges = Table<'skincare_steps'>['Update']
export type SkincareCheck = Table<'skincare_checks'>['Row']
export type ShoppingItem = Table<'shopping_items'>['Row']
export type NewShoppingItem = Table<'shopping_items'>['Insert']

export type RecurringBill = Table<'recurring_bills'>['Row']
export type BankAccount = Table<'bank_accounts'>['Row']
export type NewBankAccount = Table<'bank_accounts'>['Insert']
export type BankAccountChanges = Table<'bank_accounts'>['Update']
export type AccountBalance = PublicSchema['Functions']['account_balances']['Returns'][number]
export type AccountTransfer = Table<'account_transfers'>['Row']
export type NewAccountTransfer = Table<'account_transfers'>['Insert']
export type AccountTransferChanges = Table<'account_transfers'>['Update']

export type CreditCard = Table<'credit_cards'>['Row']
export type CardPurchase = Table<'card_purchases'>['Row']
export type NewCardPurchase = Table<'card_purchases'>['Insert']
export type CardPurchaseChanges = Table<'card_purchases'>['Update']
/** Data prevista para pagar um vencimento. */
export type BillPlan = Table<'bill_plans'>['Row']
export type NewBillPlan = Table<'bill_plans'>['Insert']
/** Conta com o item da agenda que dá os vencimentos. */
export type RecurringBillWithItem = RecurringBill & {
  item: Pick<Item, 'id' | 'date' | 'rrule' | 'archived_at'> | null
}

// Projetos pessoais
export type Project = Table<'projects'>['Row']
export type NewProject = Table<'projects'>['Insert']
export type ProjectChanges = Table<'projects'>['Update']
export type ProjectStatus = PublicSchema['Enums']['project_status']
export type ProjectTask = Table<'project_tasks'>['Row']
export type NewProjectTask = Table<'project_tasks'>['Insert']
export type ProjectTaskChanges = Table<'project_tasks'>['Update']

// Biblioteca
export type BookStatus = PublicSchema['Enums']['book_status']
export type Book = Table<'books'>['Row']
export type NewBook = Table<'books'>['Insert']
export type BookChanges = Table<'books'>['Update']
export type ReadingLog = Table<'reading_logs'>['Row']
export type NewReadingLog = Table<'reading_logs'>['Insert']
export type ReadingLogChanges = Table<'reading_logs'>['Update']

// Metas e objetivos
export type GoalPeriod = PublicSchema['Enums']['goal_period']
export type GoalSource = PublicSchema['Enums']['goal_source']
export type Goal = Table<'goals'>['Row']
export type NewGoal = Table<'goals'>['Insert']
export type GoalChanges = Table<'goals'>['Update']
export type GoalCheckin = Table<'goal_checkins'>['Row']
export type NewGoalCheckin = Table<'goal_checkins'>['Insert']
export type GoalCheckinChanges = Table<'goal_checkins'>['Update']

// Diário pessoal
export type JournalEntry = Table<'journal_entries'>['Row']
export type NewJournalEntry = Table<'journal_entries'>['Insert']
export type JournalEntryChanges = Table<'journal_entries'>['Update']
