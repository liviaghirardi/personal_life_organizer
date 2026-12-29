import { CalendarDays, List, NotebookPen, Plus, Search } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { useSearchParams } from 'react-router'
import { type ISODate, todayISO } from '../../lib/dates'
import { useOnline } from '../../lib/offline/connection'
import { useDebounced } from '../../lib/useDebounced'
import { useToast } from '../../ui/useToast'
import { DiaryCalendar } from './DiaryCalendar'
import type { EntrySummary } from './diary'
import { EntryCard } from './EntryCard'
import { EntryPanel } from './EntryEditor'
import { useCreateEntry, useEntries, useSaveEntry } from './hooks'
import { unsavedChanges, unsavedIds } from './unsaved'

const card = 'rounded-card border border-line bg-surface'
const chip = (on: boolean) =>
  `flex min-h-11 items-center gap-1.5 rounded-full border px-3.5 text-sm ${
    on
      ? 'border-lavender-mist bg-lavender-mist font-medium text-plum'
      : 'border-line bg-surface hover:bg-porcelain'
  }`

export function DiaryPage() {
  const today = todayISO()
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const selectedId = params.get('registro')
  const [view, setView] = useState<'lista' | 'calendario'>('lista')
  const [day, setDay] = useState<ISODate>(today)
  const [query, setQuery] = useState('')
  const [important, setImportant] = useState(false)
  const create = useCreateEntry()
  useResendUnsaved(selectedId)

  const open = (id: string) =>
    // Do primeiro registro aberto, "voltar" leva à lista; entre registros, não acumula.
    setParams({ registro: id }, { replace: selectedId !== null })
  const close = () => setParams({}, { replace: true })

  function write(date: ISODate) {
    create.mutate(date, {
      onSuccess: (entry) => open(entry.id),
      onError: () => toast.show('Não deu para criar o registro agora. Tente de novo.'),
    })
  }

  return (
    <section className="flex flex-col gap-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-semibold md:text-3xl">Diário pessoal</h1>
        <button
          type="button"
          onClick={() => write(today)}
          disabled={create.isPending}
          className="flex min-h-11 items-center gap-2 rounded-xl bg-plum px-4 text-sm font-semibold text-on-accent hover:bg-deep-aubergine disabled:opacity-60"
        >
          <Plus size={16} strokeWidth={2} aria-hidden="true" />
          Novo registro
        </button>
      </header>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-[minmax(0,20rem)_minmax(0,1fr)] md:items-start">
        {/* No celular, o registro aberto ocupa a tela; a lista volta ao fechar. */}
        <div className={`min-w-0 flex-col gap-3 md:flex ${selectedId ? 'hidden' : 'flex'}`}>
          <div role="group" aria-label="Ver como" className="flex gap-1.5">
            <button
              type="button"
              aria-pressed={view === 'lista'}
              onClick={() => setView('lista')}
              className={chip(view === 'lista')}
            >
              <List size={15} strokeWidth={1.8} aria-hidden="true" />
              Lista
            </button>
            <button
              type="button"
              aria-pressed={view === 'calendario'}
              onClick={() => setView('calendario')}
              className={chip(view === 'calendario')}
            >
              <CalendarDays size={15} strokeWidth={1.8} aria-hidden="true" />
              Calendário
            </button>
          </div>
          {view === 'lista' ? (
            <EntryList
              today={today}
              query={query}
              onQuery={setQuery}
              important={important}
              onImportant={setImportant}
              selectedId={selectedId}
              onOpen={open}
            />
          ) : (
            <DiaryCalendar
              today={today}
              day={day}
              onDay={setDay}
              selectedId={selectedId}
              onOpen={open}
              onWrite={write}
              writing={create.isPending}
            />
          )}
        </div>

        {selectedId ? (
          <EntryPanel key={selectedId} id={selectedId} onClose={close} />
        ) : (
          <div className={`${card} hidden flex-col items-center p-12 text-center md:flex`}>
            <NotebookPen size={32} strokeWidth={1.4} aria-hidden="true" className="text-orchid" />
            <p className="mt-3 font-medium">Um espaço só seu.</p>
            <p className="mt-1 max-w-sm text-sm text-muted">
              Abra um registro ou comece um novo. Uma linha já vale, e não precisa ser todo dia.
            </p>
          </div>
        )}
      </div>
    </section>
  )
}

/** Envia o que ficou por salvar de registros que não estão mais abertos. */
function useResendUnsaved(openId: string | null) {
  const online = useOnline()
  const { mutate } = useSaveEntry()
  useEffect(() => {
    if (!online) return
    for (const id of unsavedIds()) {
      const changes = unsavedChanges(id)
      if (changes && id !== openId) mutate({ id, changes })
    }
  }, [online, openId, mutate])
}

function EntryList({
  today,
  query,
  onQuery,
  important,
  onImportant,
  selectedId,
  onOpen,
}: {
  today: ISODate
  query: string
  onQuery: (query: string) => void
  important: boolean
  onImportant: (important: boolean) => void
  selectedId: string | null
  onOpen: (id: string) => void
}) {
  const id = useId()
  const search = useDebounced(query).trim()
  const entries = useEntries({ query: search, important })
  // Um registro novo no meio da paginação pode repetir o último da parte anterior.
  const list = [
    ...new Map((entries.data?.pages.flat() ?? []).map((e): [string, EntrySummary] => [e.id, e])),
  ].map(([, e]) => e)

  return (
    <>
      <div className="relative">
        <label htmlFor={id} className="sr-only">
          Buscar no diário
        </label>
        <Search
          size={16}
          strokeWidth={1.8}
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted"
        />
        <input
          id={id}
          type="search"
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          maxLength={200}
          autoComplete="off"
          placeholder="Buscar palavra ou #marcador"
          className="min-h-11 w-full rounded-xl border border-line bg-surface pr-3 pl-9"
        />
      </div>
      <div role="group" aria-label="Filtrar registros" className="flex flex-wrap gap-1.5">
        <button
          type="button"
          aria-pressed={!important}
          onClick={() => onImportant(false)}
          className={chip(!important)}
        >
          Todos
        </button>
        <button
          type="button"
          aria-pressed={important}
          onClick={() => onImportant(true)}
          className={chip(important)}
        >
          Momentos importantes
        </button>
      </div>

      {entries.isPending ? (
        <p role="status" className="text-sm text-muted">
          Carregando seus registros…
        </p>
      ) : entries.isError && list.length === 0 ? (
        <div className={`${card} p-5`}>
          <p>Não deu para carregar o diário agora.</p>
          <button
            type="button"
            onClick={() => void entries.refetch()}
            className="mt-3 min-h-11 font-medium text-plum underline-offset-4 hover:underline"
          >
            Tentar de novo
          </button>
        </div>
      ) : list.length === 0 ? (
        <p role="status" className={`${card} p-5 text-sm text-muted`}>
          {search
            ? `Nada encontrado para "${search}". Tente outra palavra ou só o começo dela.`
            : important
              ? 'Os momentos que você marcar com a estrela aparecem aqui.'
              : 'Seu diário está em branco, esperando a primeira linha.'}
        </p>
      ) : (
        <ul aria-label="Seus registros" className="flex flex-col gap-2">
          {list.map((e) => (
            <li key={e.id}>
              <EntryCard
                entry={e}
                today={today}
                query={search}
                current={e.id === selectedId}
                onOpen={() => onOpen(e.id)}
              />
            </li>
          ))}
        </ul>
      )}
      {entries.hasNextPage && (
        <button
          type="button"
          onClick={() => void entries.fetchNextPage()}
          disabled={entries.isFetchingNextPage}
          className="min-h-11 rounded-xl border border-line bg-surface px-4 text-sm font-medium text-plum hover:border-soft-lilac disabled:opacity-60"
        >
          {entries.isFetchingNextPage ? 'Carregando…' : 'Ver registros mais antigos'}
        </button>
      )}
    </>
  )
}
