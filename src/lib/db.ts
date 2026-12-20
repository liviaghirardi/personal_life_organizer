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
