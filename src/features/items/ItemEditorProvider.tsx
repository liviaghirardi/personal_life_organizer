import { type ReactNode, useCallback, useState } from 'react'
import type { Item } from '../../lib/db'
import { ItemEditor } from './ItemEditor'
import { ItemEditorContext, type OpenItemEditor } from './itemEditorContext'
import type { ItemDraft } from './itemDraft'

type Target = { key: number; item?: Item; defaults?: Partial<ItemDraft> }

export function ItemEditorProvider({ children }: { children: ReactNode }) {
  const [target, setTarget] = useState<Target | null>(null)

  const open = useCallback<OpenItemEditor>((t) => {
    setTarget({ key: Date.now(), ...t })
  }, [])

  return (
    <ItemEditorContext.Provider value={open}>
      {children}
      {target && (
        <ItemEditor
          key={target.key}
          item={target.item}
          defaults={target.defaults}
          onClose={() => setTarget(null)}
        />
      )}
    </ItemEditorContext.Provider>
  )
}
