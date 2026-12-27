// Carregado pelo service worker do app (workbox.importScripts em vite.config.ts).
// Mostra os avisos que chegam e abre a tela certa ao tocar neles.

self.addEventListener('push', (event) => {
  let message = {}
  try {
    message = event.data?.json() ?? {}
  } catch {
    // Mesmo sem entender o conteúdo, o navegador exige mostrar algo.
  }
  event.waitUntil(
    self.registration.showNotification(message.title || 'LUNÉ', {
      body: message.body || '',
      tag: message.tag,
      icon: '/pwa-192x192.png',
      lang: 'pt-BR',
      data: { url: message.url || '/' },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = new URL(event.notification.data?.url || '/', self.location.origin)
  // Só telas do próprio app.
  const target = url.origin === self.location.origin ? url.href : self.location.origin
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window' })
      for (const client of windows) {
        try {
          await client.navigate(target)
          await client.focus()
          return
        } catch {
          // Esta janela não pode ser usada: tenta a próxima.
        }
      }
      await self.clients.openWindow(target)
    })(),
  )
})
