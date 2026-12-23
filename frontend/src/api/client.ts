import { normalizeApiError } from './errors'

export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8090/api').replace(/\/$/, '')

export async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, init)
  const payload = await response.json().catch(() => null)

  if (!response.ok) {
    throw normalizeApiError(payload, response.status)
  }
  return payload as T
}
