export interface GenerateRequest {
  storyTitle: string
  summary?: string
  acceptanceCriteria: string
  description?: string
  additionalInfo?: string
  routingMode?: 'auto' | 'specific'
  preferredProvider?: 'groq' | 'openai' | 'anthropic'
  preferredModel?: string
  complexityOverride?: 'low' | 'medium' | 'high'
  allowFallback?: boolean
}

export interface TestCase {
  id: string
  title: string
  steps: string[]
  testData?: string
  expectedResult: string
  category: string
}

export interface GenerateResponse {
  cases: TestCase[]
  model?: string
  promptTokens: number
  completionTokens: number
  provider?: 'groq' | 'openai' | 'anthropic'
  routingReason?: string
  fallbackUsed?: boolean
  requestId?: string
}

export interface JiraConfigResponse {
  baseUrl: string
  email: string
  apiTokenConfigured: boolean
  isConfigured: boolean
}

export interface JiraStory {
  key: string
  summary: string
  description: string
  acceptanceCriteria: string
  issueType: string
  status: string
}

export interface JiraConnectResponse {
  connected: boolean
  stories: JiraStory[]
}

export interface ModelCatalogEntry {
  id: string
  provider: 'groq' | 'openai' | 'anthropic'
  model: string
  enabled: boolean
  contextClass: 'standard' | 'large'
}

export interface ModelCatalogResponse {
  defaultRoutingMode: 'auto' | 'specific'
  allowSpecificSelection: boolean
  allowFallbackDefault: boolean
  models: ModelCatalogEntry[]
}