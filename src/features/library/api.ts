import type { Book, BookChanges, Goal, NewBook, NewReadingLog } from '../../lib/db'
import { supabase } from '../../lib/supabase'
import { type BookWithLogs, goalTitle, retitle } from './library'

export async function fetchBooks(): Promise<BookWithLogs[]> {
  const { data, error } = await supabase
    .from('books')
    .select('*, reading_logs(*)')
    .order('created_at', { ascending: false })
  if (error) throw error
  return data
}

export async function createBook(values: NewBook): Promise<void> {
  const { error } = await supabase.from('books').insert(values)
  if (error) throw error
}

export async function updateBook(id: Book['id'], changes: BookChanges): Promise<void> {
  const { error } = await supabase.from('books').update(changes).eq('id', id)
  if (error) throw error
}

/** Exclui o livro; as leituras e anotações vão junto. */
export async function deleteBook(id: string): Promise<void> {
  const { error } = await supabase.from('books').delete().eq('id', id)
  if (error) throw error
}

export async function createLog(values: NewReadingLog): Promise<void> {
  const { error } = await supabase.from('reading_logs').insert(values)
  if (error) throw error
}

export async function deleteLog(id: string): Promise<void> {
  const { error } = await supabase.from('reading_logs').delete().eq('id', id)
  if (error) throw error
}

/** A meta de livros do ano: uma meta comum (goals) com origem na leitura. */
export async function fetchBookGoal(year: number): Promise<Goal | null> {
  const { data, error } = await supabase
    .from('goals')
    .select('*')
    .eq('source', 'leitura')
    .eq('period', 'ano')
    .eq('period_start', `${year}-01-01`)
    .order('created_at')
    .limit(1)
    .maybeSingle()
  if (error) throw error
  return data
}

export async function saveBookGoal(input: {
  year: number
  target: number
  goal: Goal | null
}): Promise<void> {
  const { year, target, goal } = input
  const { error } = goal
    ? await supabase
        .from('goals')
        .update({ target_value: target, title: retitle(goal, target) })
        .eq('id', goal.id)
    : await supabase.from('goals').insert({
        title: goalTitle(target),
        area: 'biblioteca',
        period: 'ano',
        period_start: `${year}-01-01`,
        source: 'leitura',
        target_value: target,
        unit: 'livros',
      })
  if (error) throw error
}
