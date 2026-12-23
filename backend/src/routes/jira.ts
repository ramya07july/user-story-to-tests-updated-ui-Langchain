import express from 'express'
import { JiraConnectionConfigSchema } from '../schemas'

export const jiraRouter = express.Router()

interface JiraField {
  id: string
  name: string
}

interface JiraIssue {
  key: string
  fields: {
    summary?: string
    description?: unknown
    issuetype?: { name?: string }
    status?: { name?: string }
    [fieldId: string]: unknown
  }
}

function toPlainText(value: unknown): string {
  if (!value || typeof value !== 'object') return ''

  const node = value as { text?: unknown; content?: unknown }
  const ownText = typeof node.text === 'string' ? node.text : ''
  const childText = Array.isArray(node.content) ? node.content.map(toPlainText).filter(Boolean).join(' ') : ''
  return [ownText, childText].filter(Boolean).join(' ').trim()
}

jiraRouter.get('/config', (_req: express.Request, res: express.Response): void => {
  const baseUrl = process.env.JIRA_API_BASE || ''
  const email = process.env.JIRA_EMAIL_ID || process.env.JIRA_EMAIL || ''
  const apiTokenConfigured = Boolean(process.env.JIRA_API_KEY)

  res.json({
    baseUrl,
    email,
    apiTokenConfigured,
    isConfigured: Boolean(baseUrl && email && apiTokenConfigured)
  })
})

jiraRouter.post('/connect', async (_req: express.Request, res: express.Response): Promise<void> => {
  const validation = JiraConnectionConfigSchema.safeParse({
    baseUrl: process.env.JIRA_API_BASE,
    email: process.env.JIRA_EMAIL_ID || process.env.JIRA_EMAIL,
    apiToken: process.env.JIRA_API_KEY
  })
  if (!validation.success) {
    res.status(503).json({ error: 'Configure JIRA_API_BASE, JIRA_EMAIL_ID, and JIRA_API_KEY in the backend .env file.' })
    return
  }

  const { baseUrl, email, apiToken } = validation.data
  const authorization = `Basic ${Buffer.from(`${email}:${apiToken}`).toString('base64')}`
  const headers = { Authorization: authorization, Accept: 'application/json' }
  const apiUrl = new URL('/rest/api/3/', baseUrl)

  try {
    const identityResponse = await fetch(new URL('myself', apiUrl), { headers })
    if (identityResponse.status === 401 || identityResponse.status === 403) {
      res.status(401).json({ error: 'Jira rejected these credentials. Check the email and API token.' })
      return
    }
    if (!identityResponse.ok) {
      res.status(502).json({ error: `Jira connection check failed (${identityResponse.status}).` })
      return
    }

    let acceptanceCriteriaFieldId: string | undefined
    const fieldsResponse = await fetch(new URL('field', apiUrl), { headers })
    if (fieldsResponse.ok) {
      const fields = await fieldsResponse.json() as JiraField[]
      acceptanceCriteriaFieldId = fields.find(field => field.name.trim().toLowerCase() === 'acceptance criteria')?.id
    }

    const issueFields = ['summary', 'description', 'issuetype', 'status']
    if (acceptanceCriteriaFieldId) issueFields.push(acceptanceCriteriaFieldId)

    const searchUrl = new URL('search/jql', apiUrl)
    searchUrl.searchParams.set('jql', 'issuetype in ("Story", "User Story") ORDER BY updated DESC')
    searchUrl.searchParams.set('maxResults', '50')
    searchUrl.searchParams.set('fields', issueFields.join(','))

    const issuesResponse = await fetch(searchUrl, { headers })
    if (!issuesResponse.ok) {
      res.status(502).json({ error: `Jira connected, but story retrieval failed (${issuesResponse.status}).` })
      return
    }

    const searchData = await issuesResponse.json() as { issues?: JiraIssue[] }
    const stories = (searchData.issues || []).map(issue => ({
      key: issue.key,
      summary: issue.fields.summary || '',
      description: toPlainText(issue.fields.description),
      acceptanceCriteria: acceptanceCriteriaFieldId
        ? toPlainText(issue.fields[acceptanceCriteriaFieldId])
        : '',
      issueType: issue.fields.issuetype?.name || 'Story',
      status: issue.fields.status?.name || 'Unknown'
    }))

    res.json({ connected: true, stories })
  } catch {
    res.status(502).json({ error: 'Could not reach Jira. Check the Base URL and try again.' })
  }
})