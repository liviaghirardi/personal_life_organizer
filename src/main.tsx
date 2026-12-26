import { QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider } from 'react-router'
import { registerSW } from 'virtual:pwa-register'
import { routes } from './app/routes'
import { AuthProvider } from './lib/AuthProvider'
import { ClearCacheOnUserChange } from './lib/ClearCacheOnUserChange'
import { createQueryClient } from './lib/queryClient'
import { captureInstallPrompt } from './lib/install'
import { watchConnection } from './lib/offline/connection'
import { OfflineCache } from './lib/offline/OfflineCache'
import { followSystemTheme } from './lib/theme'
import './index.css'

const router = createBrowserRouter(routes)
const queryClient = createQueryClient()

followSystemTheme()
watchConnection()
captureInstallPrompt()
registerSW({ immediate: true })

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <ClearCacheOnUserChange />
        <OfflineCache>
          <RouterProvider router={router} />
        </OfflineCache>
      </AuthProvider>
    </QueryClientProvider>
  </StrictMode>,
)
