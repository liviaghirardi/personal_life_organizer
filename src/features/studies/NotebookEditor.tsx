import type { JSONContent } from '@tiptap/core'
import { EditorContent, useEditor } from '@tiptap/react'
import { useEffect, useRef } from 'react'
import { notebookExtensions } from './editorExtensions'
import { SEARCH_TEXT_MAX } from './notebook'

export type EditorChange = { content: JSONContent; text: string }

/**
 * Editor em blocos do caderno (Tiptap). Recebe o documento só ao abrir;
 * depois o editor é a fonte de verdade e avisa cada mudança com o JSON e o
 * texto puro (para a busca).
 */
export function NotebookEditor({
  initialContent,
  onChange,
  label,
}: {
  initialContent: JSONContent
  onChange: (change: EditorChange) => void
  /** Nome acessível da área de texto. */
  label: string
}) {
  // O Tiptap guarda o onUpdate da criação; a ref sempre aponta para o atual.
  const onChangeRef = useRef(onChange)
  useEffect(() => {
    onChangeRef.current = onChange
  }, [onChange])

  const editor = useEditor({
    extensions: notebookExtensions(),
    content: initialContent,
    editorProps: {
      attributes: {
        'aria-label': label,
        'aria-multiline': 'true',
        role: 'textbox',
        class: 'notebook-content min-h-[50vh] focus:outline-none',
      },
    },
    onUpdate: ({ editor: e }) => {
      onChangeRef.current({
        content: e.getJSON(),
        text: e.getText().slice(0, SEARCH_TEXT_MAX),
      })
    },
  })

  return <EditorContent editor={editor} />
}
