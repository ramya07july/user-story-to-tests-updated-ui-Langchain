import { apiRequest } from './api/client'
import { GenerateRequest, GenerateResponse, JiraConfigResponse, JiraConnectResponse, ModelCatalogResponse } from './types'

export async function generateTests(request: GenerateRequest): Promise<GenerateResponse> {
  return apiRequest<GenerateResponse>('/generate-tests', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(request)
  })
}

export async function getJiraConfig(): Promise<JiraConfigResponse> {
  return apiRequest<JiraConfigResponse>('/jira/config')
}

export async function connectJira(): Promise<JiraConnectResponse> {
  return apiRequest<JiraConnectResponse>('/jira/connect', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({})
  })
}

export async function getModelCatalog(): Promise<ModelCatalogResponse> {
  return apiRequest<ModelCatalogResponse>('/models')
}
