import { type Editor, Extension, type Range } from '@tiptap/core'
import { ReactRenderer } from '@tiptap/react'
import Suggestion, { type SuggestionKeyDownProps, type SuggestionProps } from '@tiptap/suggestion'
import { filterSlashCommands, type SlashCommand, type SlashCommandId } from './notebook'
import { type SlashMenuHandle, SlashMenuList, type SlashMenuProps } from './SlashMenu'

/** O que cada comando do menu "/" faz no editor (depois de apagar o "/…"). */
export function runSlashCommand(editor: Editor, range: Range, id: SlashCommandId) {
  const chain = editor.chain().focus().deleteRange(range)
  switch (id) {
    case 'titulo':
      return chain.setNode('heading', { level: 2 }).run()
    case 'subtitulo':
      return chain.setNode('heading', { level: 3 }).run()
    case 'lista':
      return chain.toggleBulletList().run()
    case 'numerada':
      return chain.toggleOrderedList().run()
    case 'checklist':
      return chain.toggleTaskList().run()
    case 'destaque':
      return chain.toggleHighlight().run()
    case 'codigo':
      return chain.toggleCodeBlock().run()
    case 'citacao':
      return chain.toggleBlockquote().run()
    case 'divisor':
      return chain.setHorizontalRule().run()
  }
}

/** Extensão do Tiptap: digitar "/" abre o menu de blocos. */
export const SlashCommands = Extension.create({
  name: 'slashCommands',
  addProseMirrorPlugins() {
    return [
      Suggestion<SlashCommand, SlashCommand>({
        editor: this.editor,
        char: '/',
        // "/" no começo da linha ou depois de um espaço (não no meio de "e/ou").
        allowedPrefixes: [' '],
        items: ({ query }) => filterSlashCommands(query),
        command: ({ editor, range, props }) => runSlashCommand(editor, range, props.id),
        render: () => {
          let renderer: ReactRenderer<SlashMenuHandle, SlashMenuProps> | null = null
          let unmount: (() => void) | null = null
          return {
            onStart: (props: SuggestionProps<SlashCommand, SlashCommand>) => {
              renderer = new ReactRenderer(SlashMenuList, {
                props: { items: props.items, command: props.command },
                editor: props.editor,
              })
              const el = renderer.element as HTMLElement
              el.style.position = 'absolute'
              el.style.zIndex = '50'
              unmount = props.mount(el)
            },
            onUpdate: (props: SuggestionProps<SlashCommand, SlashCommand>) => {
              renderer?.updateProps({ items: props.items, command: props.command })
            },
            onKeyDown: (props: SuggestionKeyDownProps) => {
              if (props.event.key === 'Escape') return false
              return renderer?.ref?.onKeyDown(props) ?? false
            },
            onExit: () => {
              unmount?.()
              renderer?.destroy()
              renderer = null
              unmount = null
            },
          }
        },
      }),
    ]
  },
})
