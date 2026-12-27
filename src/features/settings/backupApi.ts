import { supabase } from '../../lib/supabase'
import {
  lookupsOf,
  type ModuleId,
  type Row,
  type TableData,
  type TableName,
  TABLE_NAMES,
  TABLES,
  tablesOf,
} from './backup'

const PAGE = 1000
const AT_ONCE = 6

/** Todas as linhas da tabela: o servidor devolve no máximo uma página por vez. */
async function fetchTable(table: TableName): Promise<Row[]> {
  const rows: Row[] = []
  for (;;) {
    // O nome dinâmico não combina com os tipos por tabela; as colunas da chave são de TABLES.
    let query = supabase.from(table as 'items').select('*', { count: 'exact' })
    for (const column of TABLES[table].key) query = query.order(column as 'id')
    const { data, error, count } = await query.range(rows.length, rows.length + PAGE - 1)
    if (error) throw error
    for (const row of data as Row[]) {
      // Índice da busca do caderno: o banco refaz a partir do texto.
      delete row.search
      rows.push(row)
    }
    if (data.length === 0 || rows.length >= (count ?? 0)) return rows
  }
}

async function fetchTables(tables: TableName[]): Promise<TableData> {
  const data: TableData = {}
  for (let i = 0; i < tables.length; i += AT_ONCE) {
    const batch = tables.slice(i, i + AT_ONCE)
    const results = await Promise.all(batch.map(fetchTable))
    batch.forEach((table, n) => (data[table] = results[n]))
  }
  return data
}

export const fetchEverything = () => fetchTables(TABLE_NAMES)

/** O módulo e as tabelas de fora que dão nome aos ids dele. */
export async function fetchModule(module: ModuleId): Promise<TableData> {
  const data = await fetchTables(tablesOf(module))
  return { ...data, ...(await fetchTables(lookupsOf(data))) }
}
