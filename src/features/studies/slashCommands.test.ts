import { Editor } from '@tiptap/core'
import { notebookExtensions } from './editorExtensions'
import type { SlashCommandId } from './notebook'
import { runSlashCommand } from './slashCommands'

/** Editor de verdade com "/cmd" digitado; aplica o comando e devolve o 1º bloco. */
function apply(id: SlashCommandId) {
  const editor = new Editor({ extensions: notebookExtensions(), content: '<p>Texto /cmd</p>' })
  const from = editor.state.doc.textContent.indexOf('/') + 1
  runSlashCommand(editor, { from, to: from + 4 }, id)
  const json = editor.getJSON()
  editor.destroy()
  return json
}

describe('comandos do menu "/"', () => {
  it.each([
    ['titulo', { type: 'heading', attrs: { level: 2 } }],
    ['subtitulo', { type: 'heading', attrs: { level: 3 } }],
    ['lista', { type: 'bulletList' }],
    ['numerada', { type: 'orderedList' }],
    ['checklist', { type: 'taskList' }],
    ['codigo', { type: 'codeBlock' }],
    ['citacao', { type: 'blockquote' }],
  ] as const)('%s transforma o bloco', (id, expected) => {
    const json = apply(id)
    expect(json.content?.[0]).toMatchObject(expected)
    // O "/cmd" some do texto.
    expect(JSON.stringify(json)).not.toContain('/cmd')
    expect(JSON.stringify(json)).toContain('Texto')
  })

  it('divisor insere uma linha', () => {
    expect(apply('divisor').content?.map((n) => n.type)).toContain('horizontalRule')
  })

  it('destaque liga o marca-texto para o que vier a seguir', () => {
    const editor = new Editor({ extensions: notebookExtensions(), content: '<p>Texto /dest</p>' })
    const from = editor.state.doc.textContent.indexOf('/') + 1
    runSlashCommand(editor, { from, to: from + 5 }, 'destaque')
    editor.commands.insertContent('importante')
    expect(editor.getHTML()).toContain('<mark>importante</mark>')
    editor.destroy()
  })
})
