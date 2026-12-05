// Jedno miejsce na wywołania API. Typy odpowiedzi przyjdą z contract/ (task 1.4).
// Domyślnie ten sam origin: w dev przez proxy Vite, na produkcji backend serwuje dist/.
const API_URL = import.meta.env.VITE_API_URL ?? ''

export type Health = { status: 'ok' }

export async function getHealth(signal?: AbortSignal): Promise<Health> {
  const res = await fetch(`${API_URL}/health`, { signal })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return (await res.json()) as Health
}
