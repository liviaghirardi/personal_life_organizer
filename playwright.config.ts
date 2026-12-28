import { defineConfig, devices } from '@playwright/test'
import { localSupabase } from './e2e/supabase.ts'

const PORT = 4174
const { url, publishableKey } = localSupabase()

export default defineConfig({
  testDir: './e2e',
  // Fora do padrão *.test.ts / *.spec.ts para o Vitest não tentar rodar estes arquivos.
  testMatch: '**/*.e2e.ts',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : 4,
  reporter: process.env.CI ? [['github'], ['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    // O service worker responderia no lugar da rede e esconderia as chamadas dos testes.
    serviceWorkers: 'block',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'computador', use: { ...devices['Desktop Chrome'] } },
    { name: 'celular', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    // Versão de produção numa pasta própria, para não misturar com o dist/ de verdade.
    command: `npx vite build --outDir dist-e2e && npx vite preview --outDir dist-e2e --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    timeout: 120_000,
    // Um servidor já aberto poderia estar ligado ao banco de verdade.
    reuseExistingServer: false,
    // Têm prioridade sobre o .env.local.
    env: { VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: publishableKey },
  },
})
