# Frontend Implementation Planning: LangChain Model Switching

## 1. Purpose and Scope

This document defines only the frontend implementation plan for exposing LangChain model routing/fallback capabilities in the existing React/Vite application.

The frontend will:

- Preserve Jira story selection and test-case form behavior.
- Optionally allow model/provider selection and routing policy where authorized.
- Display which model/provider produced results and whether fallback was used.
- Show safe, actionable loading/error states for throttling, unavailable providers, context limits, and exhausted fallbacks.
- Integrate with the backend through versioned, typed API contracts.
- Avoid exposing provider credentials or unsafe infrastructure details.

No application code is implemented by this planning document.

## 2. Current Frontend Baseline

- React 18 and Vite.
- Main user workflow in `frontend/src/App.tsx`.
- API calls in `frontend/src/api.ts`.
- TypeScript contracts in `frontend/src/types.ts`.
- Existing capabilities:
  - Jira configuration status.
  - Jira connect and story loading.
  - Jira issue-to-form population.
  - User-story test-case generation.
  - Test-case expansion/results display.
- API base URL defaults to `http://localhost:8090/api`.
- No dedicated model/provider selection UI or routing/fallback metadata currently identified.

## 3. Target Frontend Architecture

```text
App
  -> Feature/route components
       -> Jira feature
       -> Story input feature
       -> Model policy feature
       -> Test-case results feature
  -> API client
       -> Typed request/response/error contracts
  -> Feature hooks/services
       -> Loading/error/retry state
  -> Shared UI components
```

Keep the monolithic `App.tsx` manageable by extracting only where it improves change isolation. The target should not be a premature rewrite.

## 4. Proposed Frontend Folder Structure

```text
frontend/
  src/
    App.tsx
    api/
      client.ts
      generateApi.ts
      jiraApi.ts
      modelsApi.ts
      healthApi.ts
      errors.ts
    components/
      shared/
        LoadingState/
        ErrorMessage/
        StatusBadge/
      jira/
        JiraConnection/
        JiraStorySelector/
      generation/
        StoryForm/
        ModelSelection/
        RoutingPolicy/
      results/
        TestCaseResults/
        TestCaseCard/
        GenerationMetadata/
    features/
      jira/
      generation/
    hooks/
      useJiraConfig.ts
      useModelCatalog.ts
      useTestGeneration.ts
    types/
      api.ts
      domain.ts
    config/
      env.ts
    utils/
      errorMapping.ts
      formatters.ts
  test/
    unit/
    integration/
  package.json
```

Migration can retain current files initially and add `api/`, `components/`, `hooks/`, and `types/` as features are extracted.

## 5. Dependency and Package Plan

No additional LangChain client package is required in the browser. LangChain providers and orchestration should remain server-side.

Frontend dependencies should remain focused:

- React/React DOM.
- Vite and TypeScript.
- Optional UI/state/query packages only if justified.
- Existing test tooling should be selected/added rather than assumed; React Testing Library/Vitest or the project’s established runner is acceptable.

Do not add provider SDKs or API-key configuration to Vite. Browser bundles must not contain secrets.

## 6. UX Requirements

### Story and Jira workflow

- Preserve existing required-field validation.
- Preserve Jira config and connection states.
- Preserve selected Jira story population.
- Show clear loading for Jira connect/story fetch.
- Keep Jira and generation errors separate.

### Model routing

Provide an “Automatic (recommended)” option by default.

Optional controls:

- Routing mode: automatic/specific.
- Complexity: automatic/low/medium/high override.
- Allow fallback checkbox/toggle.
- Specific provider/model dropdown when policy allows.

Do not expose every provider/model if disabled or not permitted. Catalog values must come from backend allowlist.

### Result metadata

When supplied by backend:

- Provider and model display names.
- Routing tier/reason.
- Fallback used indicator.
- Safe attempt count.
- Token usage.
- Request ID for support.

Avoid overwhelming the normal test-case view. Metadata can be in a collapsible “Generation details” section.

### Loading and errors

- Disable duplicate submission.
- Preserve previous results unless policy explicitly replaces them.
- Present provider 429 throttling, timeout, unavailable provider, context limit, invalid upstream response, and exhausted fallback as distinguishable but safe states.
- Show Retry only for retryable codes and respect Retry-After.
- Do not claim success if fallback exhausted.

## 7. API Contract Planning

Existing generation request remains compatible:

```text
storyTitle
summary?
acceptanceCriteria
description?
additionalInfo?
```

Optional routing fields:

```text
routingMode?: "auto" | "specific"
preferredProvider?: string
preferredModel?: string
complexityOverride?: "low" | "medium" | "high"
allowFallback?: boolean
```

Frontend should send only fields accepted and allowed by backend. Do not send a provider key or secret.

Generation response should preserve:

```text
cases
model?
promptTokens
completionTokens
```

Safe additions:

```text
provider?
routingReason?
fallbackUsed?
attemptCount?
requestId?
```

Model catalog response:

```text
models:
  id
  provider
  displayName
  enabled
  tiers[]
  contextClass? (safe)
routingModes
allowSpecificSelection
defaultRoutingMode
```

Standardized error:

```text
{
  error: {
    code,
    message,
    retryable,
    requestId?,
    retryAfterSeconds?
  }
}
```

The frontend API client must support both legacy `error: string` and the standardized error contract during migration, but the UI should normalize to one internal error shape.

## 8. Frontend Processing Flow

1. Load Jira config and model catalog independently.
2. Initialize routing mode to backend default.
3. User fills/picks story and acceptance criteria.
4. UI validates required fields and policy combinations.
5. Submission creates typed generation request.
6. API client adds request ID? Request ID is preferably backend-generated; frontend can optionally generate a client correlation ID if backend accepts/echoes it.
7. Loading state disables duplicate submit and displays phase-safe progress.
8. Response is validated at runtime if schema tooling is used; otherwise use narrow runtime guards and typed casting.
9. Results and optional metadata are rendered.
10. Errors are mapped to safe action-oriented messages.

Jira flow remains independent of model catalog/generation.

## 9. State and Component Plan

Recommended state:

- Jira config/loading/error.
- Jira connected/loading/stories/message.
- Story form and validation.
- Model catalog/loading/error.
- Routing policy.
- Generation loading/error/result/request metadata.
- Expanded test-case IDs.

Consider React Query or equivalent if caching/retry needs justify it. Do not add state-management infrastructure solely for this UI unless existing project complexity warrants it.

## 10. Validation

Frontend validation:

- Story title and acceptance criteria required.
- Reasonable UI length limits consistent with backend.
- Specific provider/model must exist in loaded catalog.
- Routing override and fallback must be permitted.
- Prevent duplicate submission.
- Preserve and clear stale errors intentionally.

Frontend validation is UX only; backend remains authoritative.

## 11. Error Handling and Fallback UX

Map backend codes to UI states:

- `VALIDATION_ERROR`: inline field or alert message.
- `MODEL_UNAVAILABLE`: offer automatic routing or enabled alternate model.
- `RATE_LIMITED`: show retry timing and disable retrial while cooldown active.
- `CONTEXT_LIMIT`: explain that story should be shortened or larger-context policy selected if permitted.
- `UPSTREAM_TIMEOUT`: retryable safe message.
- `INVALID_LLM_OUTPUT`: retry once only if backend policy; otherwise support escalation.
- `FALLBACK_EXHAUSTED`: no provider succeeded; show request ID/support guidance.
- Jira errors: remain Jira-specific.

The frontend must not implement speculative provider fallback; it must reflect backend decisions and policy.

## 12. Logging and Observability in Frontend

- Log only sanitized UI/API errors.
- Include request ID and route for support.
- Do not log prompt/story text or API secrets by default.
- Capture UI latency and API failure categories if an approved analytics system exists.
- Respect privacy/retention policy.
- Add breadcrumbs for Jira load, model catalog load, submit, and result render without sensitive text.

## 13. Accessibility

- Keyboard-operable Jira/story/model controls.
- Labels associated with inputs/selects.
- Live regions for loading/status/errors.
- Focus management for errors and dialogs.
- Color is not sole status indicator.
- Responsive layout and reduced motion support.
- Loading indicator with text, not animation alone.

## 14. Testing

### Unit

- API response/error normalization.
- Routing request construction.
- Catalog filtering.
- Error-to-message mapping.
- Form validation.

### Component

- Jira story population.
- Automatic/specific routing controls.
- Disabled/unavailable model state.
- Loading, success, retryable error, fallback metadata.
- Test-case expansion/reset.

### Integration

- Generate request → response → result.
- Catalog unavailable.
- Standardized 429 and Retry-After.
- Context-limit message.
- Exhausted fallback.
- Existing Jira flow.

Acceptance:

- No regression to Jira/test-case workflows.
- No secrets in browser/network payloads/logs.
- Backend routing metadata is represented accurately.
- UI handles no catalog/backend unavailable.
- Responsive and keyboard tests pass.
- Production build and typecheck pass.

## 15. Frontend Phase Plan

### Phase 0: Baseline and UX decisions

- Capture current behavior, responsive breakpoints, and API assumptions.
- Decide whether specific model selection is user-visible or administrator-controlled.
- Decide metadata visibility and fallback UX.
- Inventory Vite environment variables.

Exit: UX and API assumptions approved.

### Phase 1: API foundation

- Extract API client and typed contracts.
- Add normalized success/error handling.
- Preserve backward-compatible current calls.
- Add environment validation.

Exit: existing Jira/generation flows continue using typed client.

### Phase 2: Model catalog integration

- Add model catalog API and hook/service.
- Define safe frontend model types.
- Render loading/unavailable/empty states.

Exit: frontend receives allowlisted model data from backend.

### Phase 3: Routing controls

- Add automatic/specific routing UI.
- Add complexity override and fallback toggle if approved.
- Add catalog-based validation.

Exit: routing request is constrained to backend policy.

### Phase 4: Generation metadata and errors

- Extend generation types.
- Render provider/model/fallback metadata.
- Map standardized errors and retry guidance.
- Preserve 429 cooldown and 503 exhaustion behavior.

Exit: backend decisions are understandable and safe.

### Phase 5: Component extraction and polish

- Extract Jira/story/model/results components where justified.
- Improve accessibility/responsive behavior.
- Avoid unrelated visual redesign.

Exit: maintainable feature boundaries with no behavior regressions.

### Phase 6: Testing and production hardening

- Add focused unit/component/integration tests.
- Verify build/typecheck.
- Run browser and accessibility checks.
- Verify no secret or sensitive prompt logging.

Exit: frontend ready for backend integration/cutover.

## 16. Backend/Frontend Integration Plan

Backend work must precede visible frontend model integration. The integration should be phased:

### Integration Phase 1: Contract freeze

- Agree request/response/error schemas.
- Confirm backward compatibility.
- Confirm CORS and VITE API base URL behavior.
- Confirm whether model catalog is public or restricted.

Exit: contract examples and TypeScript/Zod definitions approved.

### Integration Phase 2: Local environments

- Backend exposes test/development ports consistently.
- Frontend .env points to backend API.
- No provider secret is placed in Vite variables.
- Local health/model/generation endpoints are available.

Exit: local frontend/backend smoke test passes.

### Integration Phase 3: Catalog and health

- Frontend loads catalog and health.
- Disabled/unavailable states are implemented.
- Backend never exposes secret/provider details.

Exit: frontend degrades safely when catalog/health unavailable.

### Integration Phase 4: Automatic routing

- Existing generate UI sends no routing override by default.
- Backend routes by complexity and returns metadata.
- Frontend renders metadata/error consistently.

Exit: automatic routing works end to end.

### Integration Phase 5: Specific selection and fallback

- Frontend sends specific selection only if catalog/policy permits.
- Backend validates and applies fallback policy.
- Frontend indicates fallback and final provider/model.

Exit: specific selection/fallback works end to end.

### Integration Phase 6: Required condition testing

Test and evidence:

- Task complexity routing: low/medium/high stories choose configured tiers.
- 429: backend retries/falls back, frontend cooldown/error and metadata are correct.
- Availability: unavailable provider/model removed/circuit-breaks and frontend safe state works.
- Context: overflow selects larger-context/compact policy and frontend explains where needed.
- all-provider failure: standardized 503/502 and request ID.

Exit: trace/log/evidence available for each condition.

### Integration Phase 7: Canary/cutover

- Feature flag controls model routing UI/backend policy.
- Rollout canary with Groq compatibility.
- Compare existing and LangChain generation behavior.
- Roll back routing policy/UI independently if needed.
- Remove direct legacy Groq path only after acceptance.

Exit: cutover and rollback tested.

## 17. Environment and Deployment

- `VITE_API_BASE_URL` remains browser-safe and must not contain credentials.
- CORS allows exact frontend origins.
- Reverse proxy/base-path handling should be documented.
- Health endpoints should not depend on paid provider calls.
- Frontend/build and backend/deployment release order is coordinated.
- Roll back UI and API contracts with compatible versions.

## 18. Post-Integration Operations

- Support uses request ID to correlate frontend and backend traces.
- Model catalog and routing policy changes do not require a frontend release when allowlisted and backward compatible.
- Product/QA dashboards distinguish routing tiers, fallback reasons, and provider/model outcomes.
- Any provider/model removal has a frontend catalog/UX grace period.
