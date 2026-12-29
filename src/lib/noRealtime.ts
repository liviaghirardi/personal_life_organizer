/**
 * Entra no lugar de `@supabase/realtime-js` no pacote do app (vite.config.ts): o
 * app não usa atualizações em tempo real, e a biblioteca pesaria em toda
 * primeira abertura. Para usar `supabase.channel(...)`, tire o alias de lá.
 */
export class RealtimeClient {
  /** O Supabase avisa o acesso novo a cada login e renovação. */
  async setAuth() {}

  channel(): never {
    throw new Error('Tempo real está desligado: tire o alias de realtime-js do vite.config.ts.')
  }

  getChannels() {
    return []
  }

  async removeChannel() {
    return 'ok' as const
  }

  async removeAllChannels() {
    return []
  }
}
