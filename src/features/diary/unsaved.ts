import type { JournalEntryChanges } from '../../lib/db'

/**
 * O que foi escrito e ainda não chegou ao servidor (sem internet, por
 * exemplo). Fica só na memória, nunca no aparelho, e serve para o texto não se
 * perder se o PIN fechar a tela ou se outro registro for aberto.
 */
const unsaved = new Map<string, JournalEntryChanges>()

export const unsavedChanges = (id: string) => unsaved.get(id)
export const unsavedIds = () => [...unsaved.keys()]

export function keepUnsaved(id: string, changes: JournalEntryChanges) {
  unsaved.set(id, { ...unsaved.get(id), ...changes })
}

export function forgetUnsaved(id: string) {
  unsaved.delete(id)
}

/** Ao trocar de conta. */
export function forgetAllUnsaved() {
  unsaved.clear()
}
