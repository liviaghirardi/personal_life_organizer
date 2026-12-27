import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'

type Handler = (event: Record<string, unknown>) => void

/** Roda o service worker de verdade com um navegador de mentira. */
function load(windows: { navigate: () => Promise<void>; focus: () => Promise<void> }[] = []) {
  const handlers: Record<string, Handler> = {}
  const self = {
    addEventListener: (type: string, handler: Handler) => (handlers[type] = handler),
    registration: { showNotification: vi.fn() },
    location: { origin: 'https://lune.app' },
    clients: { matchAll: async () => windows, openWindow: vi.fn() },
  }
  new Function('self', readFileSync('public/push-sw.js', 'utf8'))(self)
  const fire = async (type: string, event: Record<string, unknown>) => {
    let work: unknown
    handlers[type]!({ ...event, waitUntil: (p: unknown) => (work = p) })
    await work
  }
  return { self, fire }
}

const click = (url: string) => ({ notification: { close: vi.fn(), data: { url } } })

describe('service worker das notificações', () => {
  it('mostra o aviso recebido', async () => {
    const { self, fire } = load()
    await fire('push', { data: { json: () => ({ title: 'Dentista', body: 'Agora', url: '/x' }) } })
    expect(self.registration.showNotification).toHaveBeenCalledWith(
      'Dentista',
      expect.objectContaining({ body: 'Agora', data: { url: '/x' } }),
    )
  })

  it('mostra algo mesmo com conteúdo estranho', async () => {
    const { self, fire } = load()
    await fire('push', {
      data: {
        json: () => {
          throw new Error('x')
        },
      },
    })
    expect(self.registration.showNotification).toHaveBeenCalledWith('LUNÉ', expect.anything())
  })

  it('ao tocar, usa a janela aberta ou abre uma, sempre no próprio app', async () => {
    const open = { navigate: vi.fn(async () => {}), focus: vi.fn(async () => {}) }
    const withWindow = load([open])
    await withWindow.fire('notificationclick', click('/agenda?semana=2027-01-20'))
    expect(open.navigate).toHaveBeenCalledWith('https://lune.app/agenda?semana=2027-01-20')
    expect(withWindow.self.clients.openWindow).not.toHaveBeenCalled()

    const closed = load()
    await closed.fire('notificationclick', click('https://outro.site/'))
    expect(closed.self.clients.openWindow).toHaveBeenCalledWith('https://lune.app')
  })
})
