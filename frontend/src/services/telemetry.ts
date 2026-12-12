const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL ?? '').trim().replace(/\/+$/, '')
const SUPABASE_ANON_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim()

export type UsageLogPayload = {
  event_name: string
  screen?: string
  user_id?: string | null
  metadata?: Record<string, unknown>
}

/**
 * Dispara telemetria assíncrona e silenciosa para a tabela `test_usage_logs` do
 * Supabase em paralelo às chamadas da API principal. Falhas de rede ou variáveis
 * de ambiente ausentes são ignoradas silenciosamente para nunca impactar a UX.
 */
export function trackUsageEvent(payload: UsageLogPayload): void {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) return

  const body = JSON.stringify({
    event_name: payload.event_name,
    screen: payload.screen ?? null,
    user_id: payload.user_id ?? null,
    metadata: payload.metadata ?? {},
    created_at: new Date().toISOString(),
  })

  try {
    void fetch(`${SUPABASE_URL}/rest/v1/test_usage_logs`, {
      method: 'POST',
      keepalive: true,
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal',
      },
      body,
    }).catch(() => undefined)
  } catch {
    // Intencionalmente silencioso durante a fase de testes de usabilidade.
  }
}
