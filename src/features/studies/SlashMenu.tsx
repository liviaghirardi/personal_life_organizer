import type { SuggestionKeyDownProps } from '@tiptap/suggestion'
import { forwardRef, useImperativeHandle, useState } from 'react'
import type { SlashCommand } from './notebook'

export type SlashMenuHandle = { onKeyDown: (props: SuggestionKeyDownProps) => boolean }

export type SlashMenuProps = {
  items: SlashCommand[]
  command: (item: SlashCommand) => void
}

/**
 * Lista do menu "/": setas para escolher, Enter para aplicar, Esc para fechar.
 * O foco fica no editor; a opção ativa é anunciada por aria-activedescendant.
 */
export const SlashMenuList = forwardRef<SlashMenuHandle, SlashMenuProps>(function SlashMenuList(
  { items, command },
  ref,
) {
  const [active, setActive] = useState(0)
  const [lastItems, setLastItems] = useState(items)
  // Nova busca: volta para a primeira opção.
  if (items !== lastItems) {
    setLastItems(items)
    setActive(0)
  }

  useImperativeHandle(ref, () => ({
    onKeyDown: ({ event }) => {
      if (items.length === 0) return false
      if (event.key === 'ArrowDown') {
        setActive((i) => (i + 1) % items.length)
        return true
      }
      if (event.key === 'ArrowUp') {
        setActive((i) => (i - 1 + items.length) % items.length)
        return true
      }
      if (event.key === 'Enter' || event.key === 'Tab') {
        command(items[active])
        return true
      }
      return false
    },
  }))

  if (items.length === 0) {
    return (
      <div className="w-64 rounded-xl border border-line bg-surface p-3 text-sm text-muted shadow-lg">
        Nenhum bloco com esse nome.
      </div>
    )
  }

  return (
    <div
      role="listbox"
      aria-label="Inserir bloco"
      aria-activedescendant={`slash-${items[active].id}`}
      className="max-h-80 w-64 overflow-y-auto rounded-xl border border-line bg-surface p-1 shadow-lg"
    >
      {items.map((item, i) => (
        <div
          key={item.id}
          id={`slash-${item.id}`}
          role="option"
          aria-selected={i === active}
          onMouseDown={(e) => {
            // Não tira o foco do editor.
            e.preventDefault()
            command(item)
          }}
          onMouseEnter={() => setActive(i)}
          className={`flex cursor-pointer flex-col rounded-lg px-3 py-2 ${
            i === active ? 'bg-lavender-mist' : ''
          }`}
        >
          <span className="text-sm font-medium">{item.label}</span>
          <span className="text-xs text-muted">{item.hint}</span>
        </div>
      ))}
    </div>
  )
})
