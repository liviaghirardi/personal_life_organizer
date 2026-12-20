import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { RepeatPicker } from './RepeatPicker'

// 2026-12-21 é uma segunda-feira.
function Harness({ initial = null as string | null, start = '2026-12-21' as string | null }) {
  const [value, setValue] = useState<string | null>(initial)
  return (
    <>
      <label htmlFor="rep">Repetir</label>
      <RepeatPicker id="rep" value={value} onChange={setValue} startDate={start} />
      <output data-testid="value">{value ?? 'null'}</output>
    </>
  )
}

const value = () => screen.getByTestId('value').textContent
const select = () => screen.getByLabelText('Repetir')

describe('RepeatPicker', () => {
  it('oferece atalhos a partir da data de início', () => {
    render(<Harness />)
    const labels = [...(select() as HTMLSelectElement).options].map((o) => o.text)
    expect(labels).toEqual([
      'Não se repete',
      'Todo dia',
      'De segunda a sexta',
      'Toda segunda',
      'Todo mês no dia 21',
      'Todo ano',
      'Personalizar…',
    ])
  })

  it('sem data, só oferece o que não depende dela', () => {
    render(<Harness start={null} />)
    expect((select() as HTMLSelectElement).options).toHaveLength(4)
  })

  it('escolhe um atalho e volta para "não se repete"', async () => {
    render(<Harness />)
    await userEvent.selectOptions(select(), 'Todo dia')
    expect(value()).toBe('FREQ=DAILY')
    await userEvent.selectOptions(select(), 'Não se repete')
    expect(value()).toBe('null')
  })

  it('personaliza dias da semana e intervalo', async () => {
    render(<Harness />)
    await userEvent.selectOptions(select(), 'Personalizar…')
    expect(value()).toBe('FREQ=WEEKLY;BYDAY=MO')

    await userEvent.click(screen.getByRole('button', { name: 'Quarta' }))
    expect(value()).toBe('FREQ=WEEKLY;BYDAY=MO,WE')
    expect(screen.getByText('Toda segunda e quarta')).toBeInTheDocument()

    const interval = screen.getByLabelText('A cada')
    await userEvent.clear(interval)
    await userEvent.type(interval, '2')
    expect(value()).toBe('FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,WE')
  })

  it('não deixa ficar sem nenhum dia', async () => {
    render(<Harness />)
    await userEvent.selectOptions(select(), 'Personalizar…')
    await userEvent.click(screen.getByRole('button', { name: 'Segunda' }))
    expect(value()).toBe('FREQ=WEEKLY;BYDAY=MO')
  })

  it('a cada X meses', async () => {
    render(<Harness />)
    await userEvent.selectOptions(select(), 'Personalizar…')
    await userEvent.selectOptions(screen.getByLabelText('Unidade'), 'semana')
    await userEvent.selectOptions(screen.getByLabelText('Unidade'), 'mês')
    const interval = screen.getByLabelText('A cada')
    await userEvent.clear(interval)
    await userEvent.type(interval, '3')
    expect(value()).toBe('FREQ=MONTHLY;INTERVAL=3')
    expect(screen.getByText('A cada 3 meses no dia 21')).toBeInTheDocument()
  })

  it('abre já no modo personalizado para regras fora dos atalhos', () => {
    render(<Harness initial="FREQ=DAILY;INTERVAL=2" />)
    expect(select()).toHaveValue('custom')
    expect(screen.getByLabelText('A cada')).toHaveValue(2)
  })
})
