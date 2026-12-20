import { createContext, useContext } from 'react'
import type { Item } from '../../lib/db'
import type { ItemDraft } from './itemDraft'

/** Abre o editor para um item salvo ou para um item novo (com valores iniciais). */
export type OpenItemEditor = (target: { item: Item } | { defaults?: Partial<ItemDraft> }) => void

export const ItemEditorContext = createContext<OpenItemEditor | null>(null)

export function useItemEditor(): OpenItemEditor {
  const ctx = useContext(ItemEditorContext)
  if (!ctx) throw new Error('useItemEditor precisa estar dentro de <ItemEditorProvider>')
  return ctx
}
