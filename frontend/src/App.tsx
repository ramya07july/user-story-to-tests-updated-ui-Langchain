import { useEffect, useState } from 'react'
import { connectJira, generateTests, getJiraConfig } from './api'
import { GenerateRequest, GenerateResponse, JiraConfigResponse, JiraStory, TestCase } from './types'
import { useModelCatalog } from './hooks/useModelCatalog'
import { ApiError } from './api/errors'
import { RoutingControls } from './components/generation/RoutingControls'

const initialFormData: GenerateRequest = {
  storyTitle: '',
  summary: '',
  acceptanceCriteria: '',
  description: '',
  additionalInfo: ''
}

function App() {
  const { catalog: modelCatalog, isLoading: isModelCatalogLoading, error: modelCatalogError } = useModelCatalog()
  const [formData, setFormData] = useState<GenerateRequest>(initialFormData)
  const [jiraSettings, setJiraSettings] = useState({ baseUrl: '', email: '' })
  const [jiraConfig, setJiraConfig] = useState<JiraConfigResponse | null>(null)
  const [isJiraConfigLoading, setIsJiraConfigLoading] = useState(true)
  const [jiraConnected, setJiraConnected] = useState(false)
  const [isJiraConnecting, setIsJiraConnecting] = useState(false)
  const [jiraStories, setJiraStories] = useState<JiraStory[]>([])
  const [jiraIssueKey, setJiraIssueKey] = useState('')
  const [jiraMessage, setJiraMessage] = useState('')
  const [results, setResults] = useState<GenerateResponse | null>(null)
  const [isLoading, setIsLoading] = useState<boolean>(false)
  const [error, setError] = useState<string | null>(null)
  const [expandedTestCases, setExpandedTestCases] = useState<Set<string>>(new Set())
  const [routingMode, setRoutingMode] = useState<'auto' | 'specific'>('auto')
  const [complexityOverride, setComplexityOverride] = useState<'' | 'low' | 'medium' | 'high'>('')
  const [preferredProvider, setPreferredProvider] = useState<'groq' | 'openai' | 'anthropic' | ''>('')
  const [preferredModel, setPreferredModel] = useState('')
  const [allowFallback, setAllowFallback] = useState(true)
  const [retryAfterSeconds, setRetryAfterSeconds] = useState(0)

  useEffect(() => {
    let isCurrent = true

    getJiraConfig()
      .then(config => {
        if (!isCurrent) return
        setJiraConfig(config)
        setJiraSettings({ baseUrl: config.baseUrl, email: config.email })
      })
      .catch(err => {
        if (isCurrent) setJiraMessage(err instanceof Error ? err.message : 'Could not load Jira configuration.')
      })
      .finally(() => {
        if (isCurrent) setIsJiraConfigLoading(false)
      })

    return () => {
      isCurrent = false
    }
  }, [])

  useEffect(() => {
    if (!modelCatalog) return
    const firstEnabled = modelCatalog.models.find(model => model.enabled)
    if (firstEnabled) {
      setPreferredProvider(current => current || firstEnabled.provider)
      setPreferredModel(current => current || firstEnabled.model)
    }
  }, [modelCatalog])

  useEffect(() => {
    if (retryAfterSeconds <= 0) return
    const timer = window.setTimeout(() => setRetryAfterSeconds(current => Math.max(0, current - 1)), 1000)
    return () => window.clearTimeout(timer)
  }, [retryAfterSeconds])

  const toggleTestCaseExpansion = (testCaseId: string) => {
    const newExpanded = new Set(expandedTestCases)
    if (newExpanded.has(testCaseId)) {
      newExpanded.delete(testCaseId)
    } else {
      newExpanded.add(testCaseId)
    }
    setExpandedTestCases(newExpanded)
  }

  const handleInputChange = (field: keyof GenerateRequest, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }))
  }

  const handleJiraConnect = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    if (!jiraConfig?.isConfigured) {
      setJiraMessage('Configure JIRA_API_BASE, JIRA_EMAIL, and JIRA_API_KEY in the backend .env file.')
      return
    }

    setIsJiraConnecting(true)
    setJiraConnected(false)
    setJiraStories([])
    setJiraIssueKey('')
    setJiraMessage('Connecting to Jira and loading stories...')

    try {
      const response = await connectJira()
      setJiraConnected(response.connected)
      setJiraStories(response.stories)
      setJiraMessage(`Connected successfully. ${response.stories.length} user stor${response.stories.length === 1 ? 'y' : 'ies'} loaded.`)
    } catch (err) {
      setJiraMessage(err instanceof Error ? err.message : 'Could not connect to Jira.')
    } finally {
      setIsJiraConnecting(false)
    }
  }

  const handleJiraIssueSelect = (issueKey: string) => {
    setJiraIssueKey(issueKey)
    const issue = jiraStories.find(story => story.key === issueKey)
    if (!issue) return

    setFormData(current => ({
      ...current,
      storyTitle: issue.summary,
      summary: issue.summary,
      description: issue.description,
      acceptanceCriteria: issue.acceptanceCriteria,
      additionalInfo: `Jira issue: ${issue.key} (${issue.status})`
    }))
  }

  const handleJiraDisconnect = () => {
    setJiraConnected(false)
    setJiraStories([])
    setJiraIssueKey('')
    setJiraMessage('')
  }

  const handleReset = () => {
    setFormData({ ...initialFormData })
    handleJiraDisconnect()
    setResults(null)
    setError(null)
    setExpandedTestCases(new Set())
    setRoutingMode('auto')
    setComplexityOverride('')
    setAllowFallback(true)
    setRetryAfterSeconds(0)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!formData.storyTitle.trim() || !formData.acceptanceCriteria.trim()) {
      setError('Story Title and Acceptance Criteria are required')
      return
    }

    setIsLoading(true)
    setError(null)

    try {
      const selectedProvider = preferredProvider || undefined
      const selectedModel = preferredProvider
        ? modelCatalog?.models.find(model => model.enabled && model.provider === preferredProvider && model.model === preferredModel)?.model
        : undefined
      const response = await generateTests({
        ...formData,
        routingMode,
        preferredProvider: routingMode === 'specific' ? selectedProvider : undefined,
        preferredModel: routingMode === 'specific' ? selectedModel : undefined,
        complexityOverride: complexityOverride || undefined,
        allowFallback
      })
      setResults(response)
    } catch (err) {
      if (err instanceof ApiError) {
        const support = err.requestId ? ` Request ID: ${err.requestId}.` : ''
        setError(`${err.message}${err.retryable ? ' Please retry.' : ''}${support}`)
        if (err.code === 'RATE_LIMITED' && err.retryAfterSeconds) {
          setRetryAfterSeconds(err.retryAfterSeconds)
        }
      } else {
        setError(err instanceof Error ? err.message : 'Failed to generate tests')
      }
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div>
      <style>{`
        * {
          box-sizing: border-box;
          margin: 0;
          padding: 0;
        }

        :root {
          --bg: #f4f7f3;
          --surface: #ffffff;
          --border: #e3e8e0;
          --text: #1f2a24;
          --muted: #6b7a72;
          --brand: #00c853;
          --brand-dark: #009624;
          --brand-darker: #00791d;
          --brand-soft: #e6f7ec;
        }

        body {
          font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Roboto', sans-serif;
          color: var(--text);
          line-height: 1.6;
          min-height: 100vh;
          background:
            radial-gradient(900px 500px at 8% -8%, rgba(0,200,83,0.14), transparent 55%),
            radial-gradient(700px 400px at 100% 0%, rgba(0,200,83,0.08), transparent 50%),
            var(--bg);
          background-attachment: fixed;
        }

        @keyframes fadeUp {
          from { opacity: 0; transform: translateY(14px); }
          to { opacity: 1; transform: translateY(0); }
        }

        @keyframes floatGlow {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-6px); }
        }

        @keyframes spin { to { transform: rotate(360deg); } }

        .container {
          max-width: 95%;
          width: 100%;
          margin: 0 auto;
          padding: 24px;
          min-height: 100vh;
        }

        @media (min-width: 768px) { .container { max-width: 92%; padding: 36px; } }
        @media (min-width: 1024px) { .container { max-width: 90%; padding: 44px; } }
        @media (min-width: 1600px) { .container { max-width: 1600px; padding: 52px; } }

        .header {
          text-align: center;
          margin-bottom: 40px;
          animation: fadeUp 0.6s ease both;
        }

        .badge-pill {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          padding: 6px 14px;
          border-radius: 999px;
          background: var(--brand-soft);
          border: 1px solid rgba(0,200,83,0.35);
          color: var(--brand-darker);
          font-size: 13px;
          font-weight: 600;
          margin-bottom: 18px;
        }

        .badge-dot {
          width: 8px; height: 8px; border-radius: 50%;
          background: var(--brand);
          box-shadow: 0 0 12px var(--brand);
          animation: floatGlow 2.4s ease-in-out infinite;
        }

        .title {
          font-size: clamp(2.1rem, 5vw, 3.2rem);
          font-weight: 800;
          letter-spacing: -0.02em;
          color: var(--text);
          margin-bottom: 12px;
        }
        .title .accent { color: var(--brand-dark); }

        .subtitle {
          color: var(--muted);
          font-size: 1.05rem;
          max-width: 560px;
          margin: 0 auto;
        }

        .connection-status {
          display: flex;
          align-items: flex-start;
          gap: 12px;
          padding: 14px 18px;
          margin: 0 0 22px;
          border: 1px solid #f0dca0;
          border-radius: 12px;
          background: #fff9e8;
          color: #745b16;
          animation: fadeUp 0.4s ease both;
        }

        .connection-status.is-disconnected {
          border-color: #f2c9c3;
          background: #fff4f2;
          color: #8b332a;
        }

        .connection-status.is-connected {
          border-color: #b7e4c7;
          background: #effaf2;
          color: #23643a;
        }

        .connection-status-dot {
          flex: 0 0 auto;
          width: 9px;
          height: 9px;
          margin-top: 6px;
          border-radius: 50%;
          background: #c18b1b;
        }

        .connection-status.is-disconnected .connection-status-dot {
          background: #c4473a;
        }

        .connection-status.is-connected .connection-status-dot {
          background: #238447;
        }

        .connection-status-title {
          display: block;
          font-size: 14px;
          font-weight: 700;
        }

        .connection-status-detail {
          display: block;
          margin-top: 2px;
          font-size: 13px;
        }

        /* Side-by-side workspace — always two columns on desktop */
        .workspace {
          display: grid;
          grid-template-columns: 1fr;
          gap: 26px;
          align-items: start;
        }
        @media (min-width: 1024px) {
          .workspace {
            grid-template-columns: minmax(440px, 520px) 1fr;
          }
        }
        @media (min-width: 1600px) {
          .workspace {
            grid-template-columns: minmax(520px, 600px) 1fr;
          }
        }

        .input-column {
          min-width: 0;
          display: grid;
          align-content: start;
          gap: 20px;
        }

        .form-container {
          background: var(--surface);
          border: 1px solid var(--border);
          border-radius: 18px;
          padding: 24px;
          box-shadow: 0 10px 30px rgba(31,42,36,0.06);
          animation: fadeUp 0.6s ease 0.08s both;
        }
        @media (min-width: 1024px) {
          .input-column {
            position: sticky;
            top: 24px;
          }
        }

        .jira-section {
          padding-bottom: 20px;
          margin-bottom: 22px;
          border-bottom: 1px solid var(--border);
        }

        .jira-section-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          margin-bottom: 14px;
        }

        .jira-section-title {
          color: var(--text);
          font-size: 16px;
          font-weight: 700;
        }

        .jira-preview-label {
          color: var(--muted);
          font-size: 12px;
          font-weight: 600;
        }

        .jira-actions {
          display: flex;
          gap: 10px;
          margin-top: 4px;
        }

        .jira-actions .submit-btn {
          width: auto;
          margin-top: 0;
          padding: 10px 16px;
          font-size: 14px;
        }

        .jira-message {
          margin-top: 10px;
          color: var(--muted);
          font-size: 12px;
        }

        .jira-message.error { color: #b3261e; }

        .jira-credential-status {
          display: inline-flex;
          align-items: center;
          gap: 7px;
          min-height: 42px;
          padding: 0 12px;
          border: 1px solid var(--border);
          border-radius: 11px;
          background: #fbfdfa;
          color: var(--muted);
          font-size: 14px;
        }

        .jira-credential-status.is-configured { color: #23643a; }
        .jira-credential-status.is-missing { color: #8b332a; }

        .jira-empty { margin-top: 12px; color: var(--muted); font-size: 13px; }

        .form-group { margin-bottom: 16px; }
        .form-group:last-of-type { margin-bottom: 0; }

        .form-label {
          display: block;
          font-weight: 600;
          margin-bottom: 8px;
          color: var(--text);
          font-size: 14px;
        }
        .form-label .req { color: var(--brand-dark); margin-left: 3px; }

        .form-input, .form-textarea {
          width: 100%;
          padding: 12px 14px;
          border: 1px solid var(--border);
          border-radius: 11px;
          font-size: 14px;
          color: var(--text);
          background: #fbfdfa;
          transition: border-color 0.2s, box-shadow 0.2s, background 0.2s;
          font-family: inherit;
        }

        .form-input::placeholder, .form-textarea::placeholder { color: #9aa89f; }

        .form-input:focus, .form-textarea:focus {
          outline: none;
          border-color: var(--brand);
          background: #fff;
          box-shadow: 0 0 0 4px rgba(0,200,83,0.18);
        }

        .form-textarea { resize: none; min-height: 96px; }
        .form-textarea.tall { min-height: 120px; }

        .submit-btn {
          margin-top: 20px;
          width: 100%;
          background: linear-gradient(120deg, var(--brand), var(--brand-dark));
          color: #fff;
          border: none;
          padding: 13px 28px;
          border-radius: 12px;
          font-size: 15px;
          font-weight: 700;
          letter-spacing: 0.02em;
          cursor: pointer;
          transition: transform 0.15s ease, box-shadow 0.25s ease, filter 0.2s;
          box-shadow: 0 8px 22px rgba(0,200,83,0.35);
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 10px;
        }

        .submit-btn:hover:not(:disabled) {
          transform: translateY(-2px);
          box-shadow: 0 14px 30px rgba(0,200,83,0.45);
          filter: brightness(1.03);
        }
        .submit-btn:active:not(:disabled) { transform: translateY(0); }

        .submit-btn:disabled {
          cursor: not-allowed;
          background: #c6d4bb;
          box-shadow: none;
        }

        .form-actions {
          display: flex;
          gap: 12px;
          margin-top: 20px;
        }

        .form-actions .submit-btn {
          flex: 1;
          min-width: 0;
          width: auto;
          margin-top: 0;
          padding-inline: 16px;
        }

        .btn-spinner {
          width: 16px; height: 16px;
          border: 2px solid rgba(255,255,255,0.5);
          border-top-color: #fff;
          border-radius: 50%;
          animation: spin 0.7s linear infinite;
        }

        .output-col { min-width: 0; }

        .error-banner {
          background: #fdeceb;
          border: 1px solid #f5c2be;
          color: #b3261e;
          padding: 14px 18px;
          border-radius: 12px;
          margin-bottom: 20px;
          display: flex;
          align-items: center;
          gap: 10px;
          animation: fadeUp 0.3s ease both;
        }

        .placeholder-card {
          background:
            radial-gradient(400px 200px at 50% 0%, rgba(0,200,83,0.08), transparent 70%),
            var(--surface);
          border: 1px dashed rgba(0,200,83,0.45);
          border-radius: 18px;
          padding: 72px 34px;
          text-align: center;
          color: var(--muted);
          min-height: 420px;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          animation: fadeUp 0.5s ease both;
        }
        .placeholder-icon {
          width: 76px;
          height: 76px;
          border-radius: 20px;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 36px;
          background: var(--brand-soft);
          border: 1px solid rgba(0,200,83,0.35);
          margin-bottom: 20px;
          animation: floatGlow 3s ease-in-out infinite;
        }
        .placeholder-title {
          font-size: 1.25rem;
          font-weight: 700;
          color: var(--text);
          margin-bottom: 8px;
        }
        .placeholder-text { max-width: 360px; font-size: 14.5px; }
        .placeholder-hints {
          display: flex;
          flex-wrap: wrap;
          gap: 8px;
          justify-content: center;
          margin-top: 22px;
        }
        .placeholder-hints .meta-chip { background: #f3f6ef; }

        .loading {
          background: var(--surface);
          border: 1px solid var(--border);
          border-radius: 18px;
          text-align: center;
          padding: 56px 30px;
          color: var(--muted);
          font-size: 16px;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 16px;
          box-shadow: 0 10px 30px rgba(31,42,36,0.06);
        }
        .loading .big-spinner {
          width: 42px; height: 42px;
          border: 3px solid rgba(0,200,83,0.2);
          border-top-color: var(--brand-dark);
          border-radius: 50%;
          animation: spin 0.8s linear infinite;
        }

        .results-container {
          background: var(--surface);
          border: 1px solid var(--border);
          border-radius: 18px;
          padding: 30px;
          box-shadow: 0 10px 30px rgba(31,42,36,0.06);
          animation: fadeUp 0.5s ease both;
        }

        .results-header {
          margin-bottom: 20px;
          padding-bottom: 18px;
          border-bottom: 1px solid var(--border);
        }

        .results-title {
          font-size: 1.5rem;
          font-weight: 700;
          color: var(--text);
          margin-bottom: 12px;
        }

        .results-meta { display: flex; flex-wrap: wrap; gap: 8px; }
        .meta-chip {
          font-size: 12.5px;
          color: var(--brand-darker);
          background: var(--brand-soft);
          border: 1px solid rgba(0,200,83,0.3);
          padding: 5px 12px;
          border-radius: 999px;
          font-weight: 600;
        }

        .table-container { overflow-x: auto; border-radius: 12px; }

        .results-table {
          width: 100%;
          border-collapse: separate;
          border-spacing: 0;
          margin-top: 6px;
        }

        .results-table th {
          background: #f6f9f2;
          font-weight: 700;
          color: var(--muted);
          text-transform: uppercase;
          font-size: 11.5px;
          letter-spacing: 0.06em;
          padding: 13px 14px;
          text-align: left;
          border-bottom: 1px solid var(--border);
        }

        .results-table td {
          padding: 14px;
          text-align: left;
          border-bottom: 1px solid #eef1ec;
          color: var(--text);
          font-size: 14px;
          vertical-align: top;
        }

        .results-table tbody tr.row-main { transition: background 0.15s; }
        .results-table tbody tr.row-main:hover { background: #f7faf3; }

        .cat-badge {
          display: inline-flex;
          align-items: center;
          padding: 4px 12px;
          border-radius: 999px;
          font-size: 12px;
          font-weight: 600;
          border: 1px solid transparent;
          text-transform: capitalize;
        }
        .category-positive { color: #1f8a4c; background: #e6f6ec; border-color: #b7e4c7; }
        .category-negative { color: #c0392b; background: #fdecea; border-color: #f5c2be; }
        .category-edge { color: #b8860b; background: #fcf3d9; border-color: #f0dca0; }
        .category-authorization { color: #7d3cc0; background: #f3e9fb; border-color: #ddc6f2; }
        .category-non-functional { color: #2b6cb0; background: #e7f0fa; border-color: #c0d8f0; }

        .test-case-id {
          cursor: pointer;
          color: var(--brand-darker);
          font-weight: 700;
          padding: 6px 10px;
          border-radius: 8px;
          transition: background-color 0.2s;
          display: inline-flex;
          align-items: center;
          gap: 8px;
        }
        .test-case-id:hover { background: var(--brand-soft); }
        .test-case-id.expanded { background: var(--brand-soft); }

        .expand-icon {
          font-size: 9px;
          transition: transform 0.2s;
          color: var(--muted);
        }
        .expand-icon.expanded { transform: rotate(90deg); color: var(--brand-dark); }

        .expanded-details {
          margin-top: 8px;
          background: #f8faf5;
          border: 1px solid var(--border);
          border-radius: 12px;
          padding: 20px;
          animation: fadeUp 0.3s ease both;
        }

        .details-title { margin-bottom: 16px; color: var(--text); font-size: 15px; font-weight: 700; }

        .step-item {
          background: #fff;
          border: 1px solid var(--border);
          border-radius: 10px;
          padding: 14px;
          margin-bottom: 10px;
          transition: border-color 0.2s, box-shadow 0.2s;
        }
        .step-item:hover {
          border-color: var(--brand);
          box-shadow: 0 4px 12px rgba(0,200,83,0.15);
        }

        .step-header {
          display: grid;
          grid-template-columns: 70px 1fr 1fr 1fr;
          gap: 15px;
          align-items: start;
        }

        .step-id {
          font-weight: 700;
          color: #fff;
          background: linear-gradient(120deg, var(--brand), var(--brand-dark));
          padding: 5px 8px;
          border-radius: 8px;
          text-align: center;
          font-size: 12px;
        }
        .step-description { color: var(--text); line-height: 1.5; font-size: 13.5px; }
        .step-test-data { color: var(--muted); font-style: italic; font-size: 13px; }
        .step-expected { color: #1f8a4c; font-weight: 500; font-size: 13px; }

        .step-labels {
          display: grid;
          grid-template-columns: 70px 1fr 1fr 1fr;
          gap: 15px;
          margin-bottom: 12px;
          font-weight: 700;
          color: var(--muted);
          font-size: 11px;
          text-transform: uppercase;
          letter-spacing: 0.06em;
        }
      `}</style>

      <div className="container">
        <div className="header">
          <span className="badge-pill">
            <span className="badge-dot"></span>
            AI-Powered Test Generation
          </span>
          <h1 className="title">User Story to <span className="accent">Tests</span></h1>
          <p className="subtitle">Turn user stories into comprehensive, structured test cases in seconds.</p>
        </div>

        <div role="status" aria-live="polite" style={{ marginBottom: '16px', textAlign: 'center' }}>
          {isModelCatalogLoading
            ? 'Loading model catalog...'
            : modelCatalogError
              ? `Model catalog unavailable: ${modelCatalogError}`
              : modelCatalog?.models.filter(model => model.enabled).length
                ? `${modelCatalog.models.filter(model => model.enabled).length} model${modelCatalog.models.filter(model => model.enabled).length === 1 ? '' : 's'} available.`
                : 'No enabled models are available.'}
        </div>

        <div
          className={`connection-status ${jiraConnected ? 'is-connected' : 'is-disconnected'}`}
          role="status"
          aria-live="polite"
        >
          <span className="connection-status-dot" aria-hidden="true"></span>
          <span>
            <span className="connection-status-title">
              {isJiraConnecting ? 'Connecting to Jira' : jiraConnected ? 'Connected to Jira' : 'Not connected to Jira'}
            </span>
            <span className="connection-status-detail">
              {isJiraConnecting
                ? 'Verifying credentials and retrieving user stories.'
                : jiraConnected
                  ? `${jiraStories.length} user stor${jiraStories.length === 1 ? 'y' : 'ies'} available.`
                  : 'Enter your Jira Cloud details to verify the connection and load user stories.'}
            </span>
          </span>
        </div>

        <div className="workspace">
          <div className="input-column">
            <form onSubmit={handleJiraConnect} className="form-container jira-form">
            <section className="jira-section" aria-labelledby="jiraSectionTitle">
              <div className="jira-section-header">
                <h2 id="jiraSectionTitle" className="jira-section-title">Connect Jira</h2>
                <span className="jira-preview-label">Jira Cloud</span>
              </div>

              <div className="form-group">
                <label htmlFor="jiraBaseUrl" className="form-label">Base URL</label>
                <input
                  id="jiraBaseUrl"
                  type="url"
                  className="form-input"
                  value={jiraSettings.baseUrl}
                  placeholder="https://your-company.atlassian.net"
                  autoComplete="url"
                  readOnly
                />
              </div>

              <div className="form-group">
                <label htmlFor="jiraEmail" className="form-label">Email ID</label>
                <input
                  id="jiraEmail"
                  type="email"
                  className="form-input"
                  value={jiraSettings.email}
                  placeholder="you@example.com"
                  autoComplete="email"
                  readOnly
                />
              </div>

              <div className="form-group">
                <label htmlFor="jiraApiToken" className="form-label">Jira API token</label>
                <div
                  id="jiraApiToken"
                  className={`jira-credential-status ${jiraConfig?.apiTokenConfigured ? 'is-configured' : 'is-missing'}`}
                  role="status"
                >
                  {isJiraConfigLoading
                    ? 'Checking backend configuration...'
                    : jiraConfig?.apiTokenConfigured
                      ? 'Configured in backend environment'
                      : 'Not configured in backend environment'}
                </div>
              </div>

              <div className="jira-actions">
                <button type="submit" className="submit-btn" disabled={isJiraConnecting}>
                  {isJiraConnecting ? 'Connecting...' : jiraConnected ? 'Refresh stories' : 'Connect Jira'}
                </button>
                {jiraConnected && (
                  <button type="button" className="submit-btn" onClick={handleJiraDisconnect} disabled={isJiraConnecting}>
                    Disconnect
                  </button>
                )}
              </div>

              {jiraMessage && (
                <p className={`jira-message ${jiraConnected || isJiraConnecting ? '' : 'error'}`} role="status">
                  {jiraMessage}
                </p>
              )}

              {jiraConnected && jiraStories.length === 0 && (
                <p className="jira-empty">Connected, but no issues with the Story issue type were found.</p>
              )}

              {jiraStories.length > 0 && (
                <div className="form-group" style={{ marginTop: '16px' }}>
                  <label htmlFor="jiraIssue" className="form-label">User stories</label>
                  <select
                    id="jiraIssue"
                    className="form-input"
                    value={jiraIssueKey}
                    onChange={(event) => handleJiraIssueSelect(event.target.value)}
                  >
                    <option value="">Select a Jira user story</option>
                    {jiraStories.map(story => (
                      <option key={story.key} value={story.key}>
                        {story.key} | {story.summary} | {story.status}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </section>
            </form>

            <form onSubmit={handleSubmit} className="form-container">
            <div className="form-group">
              <label htmlFor="storyTitle" className="form-label">
                Story Title <span className="req">*</span>
              </label>
              <input
                type="text"
                id="storyTitle"
                className="form-input"
                value={formData.storyTitle}
                onChange={(e) => handleInputChange('storyTitle', e.target.value)}
                placeholder="Enter the user story title..."
                required
                spellCheck={false}
                data-gramm="false"
                data-gramm_editor="false"
                data-enable-grammarly="false"
              />
            </div>

            <div className="form-group">
              <label htmlFor="summary" className="form-label">
                Summary
              </label>
              <textarea
                id="summary"
                className="form-textarea tall"
                value={formData.summary}
                onChange={(e) => handleInputChange('summary', e.target.value)}
                placeholder="Summarize the story to guide test-case generation (optional)..."
                spellCheck={false}
              />
            </div>

            <div className="form-group">
              <label htmlFor="description" className="form-label">
                Description
              </label>
              <textarea
                id="description"
                className="form-textarea tall"
                value={formData.description}
                onChange={(e) => handleInputChange('description', e.target.value)}
                placeholder="Additional description (optional)..."
                spellCheck={false}
                data-gramm="false"
                data-gramm_editor="false"
                data-enable-grammarly="false"
              />
            </div>

            <div className="form-group">
              <label htmlFor="acceptanceCriteria" className="form-label">
                Acceptance Criteria <span className="req">*</span>
              </label>
              <textarea
                id="acceptanceCriteria"
                className="form-textarea tall"
                value={formData.acceptanceCriteria}
                onChange={(e) => handleInputChange('acceptanceCriteria', e.target.value)}
                placeholder="Enter the acceptance criteria..."
                required
                spellCheck={false}
                data-gramm="false"
                data-gramm_editor="false"
                data-enable-grammarly="false"
              />
            </div>

            <div className="form-group">
              <label htmlFor="additionalInfo" className="form-label">
                Additional Info
              </label>
              <textarea
                id="additionalInfo"
                className="form-textarea"
                value={formData.additionalInfo}
                onChange={(e) => handleInputChange('additionalInfo', e.target.value)}
                placeholder="Any additional information (optional)..."
                spellCheck={false}
                data-gramm="false"
                data-gramm_editor="false"
                data-enable-grammarly="false"
              />
            </div>

            <RoutingControls
              catalog={modelCatalog}
              isCatalogLoading={isModelCatalogLoading}
              routingMode={routingMode}
              complexityOverride={complexityOverride}
              preferredProvider={preferredProvider}
              preferredModel={preferredModel}
              allowFallback={allowFallback}
              onRoutingModeChange={setRoutingMode}
              onComplexityChange={setComplexityOverride}
              onProviderChange={(provider) => {
                setPreferredProvider(provider)
                setPreferredModel(modelCatalog?.models.find(model => model.enabled && model.provider === provider)?.model || '')
              }}
              onModelChange={setPreferredModel}
              onFallbackChange={setAllowFallback}
            />

            <div className="form-actions">
              <button
                type="submit"
                className="submit-btn"
                disabled={isLoading || retryAfterSeconds > 0}
              >
                {isLoading && <span className="btn-spinner"></span>}
                {isLoading
                  ? 'Generating...'
                  : retryAfterSeconds > 0
                    ? `Retry in ${retryAfterSeconds}s`
                    : '✨ Generate Test Cases'}
              </button>
              <button
                type="button"
                className="submit-btn"
                onClick={handleReset}
                disabled={isLoading}
              >
                Reset
              </button>
            </div>
            </form>
          </div>

          <div className="output-col">
              {error && (
                <div className="error-banner">
                  <span>⚠️</span>
                  {error}
                </div>
              )}

              {isLoading && (
                <div className="loading">
                  <span className="big-spinner"></span>
                  Generating test cases...
                </div>
              )}

              {!isLoading && !results && !error && (
                <div className="placeholder-card">
                  <div className="placeholder-icon">🧪</div>
                  <div className="placeholder-title">Your test cases will appear here</div>
                  <p className="placeholder-text">
                    Fill in the story details on the left and hit Generate. We'll craft
                    positive, negative, edge, and more test cases for you.
                  </p>
                  <div className="placeholder-hints">
                    <span className="meta-chip">Positive</span>
                    <span className="meta-chip">Negative</span>
                    <span className="meta-chip">Edge</span>
                    <span className="meta-chip">Authorization</span>
                  </div>
                </div>
              )}

              {!isLoading && results && (
                <div className="results-container">
                  <div className="results-header">
                    <h2 className="results-title">Generated Test Cases</h2>
                    <div className="results-meta">
                      <span className="meta-chip">{results.cases.length} test case(s)</span>
                      {results.model && <span className="meta-chip">Model: {results.model}</span>}
                      {results.promptTokens > 0 && (
                        <span className="meta-chip">Tokens: {results.promptTokens + results.completionTokens}</span>
                      )}
                    </div>
                  </div>
                  <details style={{ margin: '12px 24px 0' }}>
                    <summary>Generation details</summary>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', paddingTop: '8px' }}>
                      {results.provider && <span className="meta-chip">Provider: {results.provider}</span>}
                      {results.routingReason && <span className="meta-chip">Routing: {results.routingReason}</span>}
                      {typeof results.fallbackUsed === 'boolean' && (
                        <span className="meta-chip">Fallback: {results.fallbackUsed ? 'Used' : 'Not used'}</span>
                      )}
                      {results.requestId && <span className="meta-chip">Request ID: {results.requestId}</span>}
                    </div>
                  </details>

                  <div className="table-container">
                    <table className="results-table">
                      <thead>
                        <tr>
                          <th>Test Case ID</th>
                          <th>Title</th>
                          <th>Category</th>
                          <th>Expected Result</th>
                        </tr>
                      </thead>
                      <tbody>
                        {results.cases.map((testCase: TestCase) => (
                          <>
                            <tr key={testCase.id} className="row-main">
                              <td>
                                <div
                                  className={`test-case-id ${expandedTestCases.has(testCase.id) ? 'expanded' : ''}`}
                                  onClick={() => toggleTestCaseExpansion(testCase.id)}
                                >
                                  <span className={`expand-icon ${expandedTestCases.has(testCase.id) ? 'expanded' : ''}`}>
                                    ▶
                                  </span>
                                  {testCase.id}
                                </div>
                              </td>
                              <td>{testCase.title}</td>
                              <td>
                                <span className={`cat-badge category-${testCase.category.toLowerCase()}`}>
                                  {testCase.category}
                                </span>
                              </td>
                              <td>{testCase.expectedResult}</td>
                            </tr>
                            {expandedTestCases.has(testCase.id) && (
                              <tr key={`${testCase.id}-details`}>
                                <td colSpan={4}>
                                  <div className="expanded-details">
                                    <h4 className="details-title">Test Steps for {testCase.id}</h4>
                                    <div className="step-labels">
                                      <div>Step ID</div>
                                      <div>Step Description</div>
                                      <div>Test Data</div>
                                      <div>Expected Result</div>
                                    </div>
                                    {testCase.steps.map((step, index) => (
                                      <div key={index} className="step-item">
                                        <div className="step-header">
                                          <div className="step-id">S{String(index + 1).padStart(2, '0')}</div>
                                          <div className="step-description">{step}</div>
                                          <div className="step-test-data">{testCase.testData || 'N/A'}</div>
                                          <div className="step-expected">
                                            {index === testCase.steps.length - 1 ? testCase.expectedResult : 'Step completed successfully'}
                                          </div>
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                </td>
                              </tr>
                            )}
                          </>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
        </div>
      </div>
    </div>
  )
}

export default App
