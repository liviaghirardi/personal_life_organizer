import '@testing-library/jest-dom/vitest'

// Testes nunca falam com o Supabase de verdade: quem precisa de dados simula a API.
vi.stubGlobal(
  'fetch',
  vi.fn(() => Promise.reject(new Error('Sem rede nos testes: simule a API com vi.mock.'))),
)
