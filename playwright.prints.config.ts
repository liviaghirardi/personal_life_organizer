import base from './playwright.config.ts'
import { defineConfig, devices } from '@playwright/test'

/** Gera os prints e o GIF do README (`npm run prints`). Não faz parte dos testes. */
export default defineConfig({
  // Espalhado, e não herdado: defineConfig(base, …) juntaria os projetos dos testes.
  ...base,
  testDir: './e2e/prints',
  testMatch: '**/*.print.ts',
  retries: 0,
  projects: [
    {
      name: 'prints',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1440, height: 900 },
        deviceScaleFactor: 1.25,
        // Os campos de data seguem o idioma do navegador, não o da página.
        launchOptions: { args: ['--lang=pt-BR'] },
      },
    },
  ],
})
