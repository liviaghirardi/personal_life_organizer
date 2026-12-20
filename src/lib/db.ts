import type { Database } from './database.types'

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
