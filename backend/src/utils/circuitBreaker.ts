interface CircuitEntry {
  failures: number
  openedUntil?: number
}

const circuits = new Map<string, CircuitEntry>()
const failureThreshold = 3
const openDurationMs = 30_000

export function isCircuitOpen(provider: string): boolean {
  const entry = circuits.get(provider)
  if (!entry?.openedUntil) return false
  if (Date.now() >= entry.openedUntil) {
    circuits.delete(provider)
    return false
  }
  return true
}

export function recordFailure(provider: string) {
  const entry = circuits.get(provider) || { failures: 0 }
  entry.failures += 1
  if (entry.failures >= failureThreshold) entry.openedUntil = Date.now() + openDurationMs
  circuits.set(provider, entry)
}

export function recordSuccess(provider: string) {
  circuits.delete(provider)
}

export function resetCircuits() {
  circuits.clear()
}
