import { act, renderHook } from '@testing-library/react'
import { useAutosave } from './useAutosave'

type Changes = { title?: string; content?: string }

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

it('junta as mudanças e salva uma vez depois da pausa', async () => {
  const save = vi.fn().mockResolvedValue(undefined)
  const { result } = renderHook(() => useAutosave<Changes>(save, 800))

  act(() => result.current.queue({ title: 'A' }))
  act(() => result.current.queue({ content: 'x' }))
  act(() => result.current.queue({ title: 'Aula 1' }))
  expect(result.current.status).toBe('pending')
  expect(save).not.toHaveBeenCalled()

  await act(() => vi.advanceTimersByTimeAsync(800))
  expect(save).toHaveBeenCalledTimes(1)
  expect(save).toHaveBeenCalledWith({ title: 'Aula 1', content: 'x' })
  expect(result.current.status).toBe('saved')
})

it('se falhar, guarda as mudanças e leva tudo na próxima vez', async () => {
  const save = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined)
  const { result } = renderHook(() => useAutosave<Changes>(save, 800))

  act(() => result.current.queue({ title: 'Aula' }))
  await act(() => vi.advanceTimersByTimeAsync(800))
  expect(result.current.status).toBe('error')

  act(() => result.current.queue({ content: 'novo' }))
  await act(() => vi.advanceTimersByTimeAsync(800))
  expect(save).toHaveBeenLastCalledWith({ title: 'Aula', content: 'novo' })
  expect(result.current.status).toBe('saved')
})

it('o que chega enquanto salva vai logo em seguida', async () => {
  let finish: () => void = () => {}
  const save = vi
    .fn()
    .mockImplementationOnce(() => new Promise<void>((r) => (finish = r)))
    .mockResolvedValue(undefined)
  const { result } = renderHook(() => useAutosave<Changes>(save, 800))

  act(() => result.current.queue({ title: 'A' }))
  await act(() => vi.advanceTimersByTimeAsync(800))
  expect(result.current.status).toBe('saving')

  act(() => result.current.queue({ title: 'B' }))
  await act(async () => finish())
  await act(() => vi.advanceTimersByTimeAsync(800))
  expect(save).toHaveBeenNthCalledWith(2, { title: 'B' })
  expect(result.current.status).toBe('saved')
})

it('ao sair, salva o que faltou na hora', async () => {
  const save = vi.fn().mockResolvedValue(undefined)
  const { result, unmount } = renderHook(() => useAutosave<Changes>(save, 800))
  act(() => result.current.queue({ content: 'último' }))
  unmount()
  await act(() => vi.advanceTimersByTimeAsync(0))
  expect(save).toHaveBeenCalledWith({ content: 'último' })
})

it('flush sem mudanças não salva nada', async () => {
  const save = vi.fn()
  const { result } = renderHook(() => useAutosave<Changes>(save, 800))
  await act(() => result.current.flush())
  expect(save).not.toHaveBeenCalled()
  expect(result.current.status).toBe('idle')
})
