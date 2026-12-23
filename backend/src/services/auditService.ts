export interface GenerationAuditEntry {
  requestId?: string
  provider?: string
  model?: string
  complexity?: string
  fallbackUsed?: boolean
  attempts?: number
  status: 'success' | 'error'
  errorCode?: string
  timestamp: string
}

const entries: GenerationAuditEntry[] = []
const limit = 1000

export function recordAudit(entry: GenerationAuditEntry) {
  entries.push(entry)
  if (entries.length > limit) entries.shift()
}

export function getRecentAudit() {
  return [...entries].reverse()
}
