import { act, render, screen, waitFor } from '@testing-library/react'
import { createRef } from 'react'
import { SLASH_COMMANDS } from './notebook'
import { NotebookEditor } from './NotebookEditor'
import { type SlashMenuHandle, SlashMenuList } from './SlashMenu'

const doc = {
  type: 'doc',
  content: [
    { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'useState' }] },
    {
      type: 'paragraph',
      content: [
        { type: 'text', text: 'Guarda um valor. ' },
        { type: 'text', marks: [{ type: 'highlight' }], text: 'Cai na prova' },
      ],
    },
    {
      type: 'taskList',
      content: [
        {
          type: 'taskItem',
          attrs: { checked: true },
          content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Refazer exercício' }] }],
        },
      ],
    },
    { type: 'horizontalRule' },
    { type: 'codeBlock', content: [{ type: 'text', text: 'const [a, setA] = useState(0)' }] },
  ],
}

describe('NotebookEditor (Tiptap)', () => {
  it('mostra os blocos do caderno: título, destaque, checklist, divisor e código', async () => {
    render(<NotebookEditor initialContent={doc} onChange={vi.fn()} label="Conteúdo de Aula 12" />)
    const box = await screen.findByRole('textbox', { name: 'Conteúdo de Aula 12' })
    await waitFor(() => expect(box.querySelector('h2')).toHaveTextContent('useState'))
    expect(box.querySelector('mark')).toHaveTextContent('Cai na prova')
    expect(box.querySelector('ul[data-type="taskList"] input[type="checkbox"]')).toBeChecked()
    expect(box.querySelector('hr')).not.toBeNull()
    expect(box.querySelector('pre code')).toHaveTextContent('useState(0)')
  })
})

describe('menu "/"', () => {
  it('navega com as setas e aplica com Enter', () => {
    const ref = createRef<SlashMenuHandle>()
    const command = vi.fn()
    render(<SlashMenuList ref={ref} items={SLASH_COMMANDS.slice(0, 3)} command={command} />)

    const key = (k: string) => ({ event: new KeyboardEvent('keydown', { key: k }) }) as never
    expect(screen.getByRole('listbox', { name: 'Inserir bloco' })).toHaveAttribute(
      'aria-activedescendant',
      'slash-titulo',
    )
    act(() => void ref.current?.onKeyDown(key('ArrowDown')))
    expect(screen.getByRole('option', { name: /Subtítulo/ })).toHaveAttribute(
      'aria-selected',
      'true',
    )
    act(() => void ref.current?.onKeyDown(key('ArrowUp')))
    act(() => void ref.current?.onKeyDown(key('ArrowUp')))
    expect(screen.getByRole('option', { name: /Lista/ })).toHaveAttribute('aria-selected', 'true')

    act(() => void ref.current?.onKeyDown(key('Enter')))
    expect(command).toHaveBeenCalledWith(SLASH_COMMANDS[2])
  })

  it('avisa quando nada combina com o que foi digitado', () => {
    render(<SlashMenuList items={[]} command={vi.fn()} />)
    expect(screen.getByText('Nenhum bloco com esse nome.')).toBeInTheDocument()
  })
})
