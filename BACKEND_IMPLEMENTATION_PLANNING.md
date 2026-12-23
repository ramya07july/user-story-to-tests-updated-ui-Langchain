# Backend Implementation Planning: LangChain Model Switching

## 1. Purpose and Scope

This document defines only the backend implementation plan for upgrading the existing Express/TypeScript user-story-to-test-case generator to use LangChain for configurable model selection and resilient fallback behavior.

The planned backend will:

- Preserve Jira story retrieval and test-case generation behavior.
- Add Groq, OpenAI, and Anthropic as LangChain provider integrations.
- Select a model/provider using explicit request policy and task-complexity rules.
- Fall back for rate limits (HTTP 429), provider/model availability failures, and context-window failures.
- Validate LLM JSON and application responses before returning data.
- Add operational configuration, logging, metrics, tracing correlation, tests, and controlled degradation.

No application code is implemented by this planning document.

## 2. Current Backend Baseline

- Runtime/API: Express 4 and TypeScript.
- Current providers: a direct Groq REST client in `backend/src/llm/groqClient.ts`.
- Jira: `POST /api/jira/connect` retrieves up to 50 stories and `GET /api/jira/config` exposes non-secret configuration status.
- Generation: `POST /api/generate-tests` validates a Zod request, builds a prompt, calls Groq, parses JSON, and validates the result.
- Configuration: environment variables loaded from the repository `.env`.
- Persistence: none identified in the current backend; Jira and model state are currently request/environment driven.
- Current limitations relevant to this change:
  - Provider-specific integration is tightly coupled in `groqClient.ts`.
  - Provider selection/fallback/retry policy is absent.
  - Context-window estimation and provider capability metadata are absent.
  - Structured response handling is manual.
  - API keys and provider configuration are not centralized.
  - Operational request/model/fallback telemetry is minimal.

## 3. Target Backend Architecture

```text
HTTP Route
  -> Request validation
  -> Authorization/configuration (if enabled)
  -> Generation service
       -> Prompt builder
       -> Complexity and routing policy
       -> Context sizing/preflight
       -> LangChain model registry
       -> Resilient model executor
       -> Structured output validator
       -> Persistence/audit/metrics
  -> Normalized API response
```

Jira remains independent:

```text
Jira route -> Jira service -> Jira REST adapter -> normalized stories
```

The model switching flow must not call Jira or providers through UI-specific code. Providers are backend adapters behind a provider-neutral interface.

## 4. Proposed Backend Folder Structure

```text
backend/
  src/
    app.ts                       # Express app construction and middleware
    server.ts                    # Process startup and graceful shutdown
    config/
      env.ts                     # Environment parsing and startup validation
      modelCatalog.ts            # Providers, models, capabilities, default chains
      routingPolicy.ts           # Complexity/task routing rules
    routes/
      generate.ts
      jira.ts
      models.ts                  # Provider/model catalog and health, where exposed
      health.ts
    services/
      generationService.ts
      routingService.ts
      fallbackService.ts
      modelHealthService.ts
      promptService.ts
      jiraService.ts
      auditService.ts
    llm/
      groqClient.ts              # Compatibility/legacy surface; migrate to adapter
      types.ts
      modelRegistry.ts
      resilientModelExecutor.ts
      providers/
        groqProvider.ts
        openAiProvider.ts
        anthropicProvider.ts
    prompts/
      testCasePrompt.ts
    schemas/
      generateSchemas.ts
      jiraSchemas.ts
      modelSchemas.ts
    middleware/
      errorHandler.ts
      requestContext.ts
      validation.ts
    observability/
      logger.ts
      metrics.ts
      tracing.ts
    persistence/
      database.ts
      repositories/
        generationRepository.ts
        providerHealthRepository.ts
        modelAttemptRepository.ts
    errors/
      appError.ts
      llmErrors.ts
    utils/
      retry.ts
      tokenEstimator.ts
      circuitBreaker.ts
  test/
    unit/
    integration/
    e2e/
    fixtures/
  .env.example
  package.json
```

This is a target structure, not a requirement to duplicate or move files in a risky “big bang” migration. Preserve public behavior and migrate incrementally.

## 5. LangChain Dependency Plan

Registry versions checked on 2026-12-23:

- `@langchain/core`: 1.5.7
- `@langchain/openai`: 1.9.1
- `@langchain/anthropic`: 1.6.12
- `@langchain/groq`: 1.3.4
- `langchain`: 1.6.14
- `zod`: 4.6.7

Recommended backend dependencies:

```text
@langchain/core
@langchain/openai
@langchain/anthropic
@langchain/groq
langchain
zod
dotenv
express
cors
node-fetch or maintained native/HTTP client (decide once; avoid duplicate clients)
```

Optional infrastructure packages should be justified during implementation:

- OpenTelemetry SDK/exporter packages for traces and metrics.
- A database driver/ORM such as `pg`/Prisma/Kysely only if PostgreSQL persistence is approved.
- `pino` for structured logging.
- `prom-client` if Prometheus is the chosen metrics platform.

Important: package versions move. At implementation start, run `npm view <package> version`, test compatibility in the backend workspace, and pin exact versions/lockfile rather than copying exact versions blindly. Do not assume provider packages expose identical options; use the installed package’s official types and examples.

## 6. Provider Abstraction

Define a provider-neutral contract conceptually:

```text
ChatModelAdapter
  - invoke(messages, options)
  - stream? (future)
  - getCapabilities()
  - isConfigured()
  - normalizeError(error)
```

Model catalog entries should include:

- Stable application ID, for example `groq-fast`.
- Provider.
- Provider model name.
- Enabled flag.
- Cost/quality tier.
- Relative speed/quality metadata.
- Maximum input/output limits.
- Supported structured-output mode.
- Environment variable for key.
- Default/complexity routing tags.

Do not expose raw provider/API-key configuration to the browser. The UI may receive only an allowlisted display name and enabled/status-safe fields.

## 7. Routing and Complexity Policy

Routing should be deterministic and auditable. A request should receive `requestedMode`, `resolvedModel`, and routing reason in audit/response metadata.

Suggested complexity inputs:

- Combined story length and acceptance-criteria length.
- Number of acceptance criteria.
- Presence of integrations/security/non-functional terms.
- Presence of large or highly ambiguous additional information.
- Optional user override (if business policy permits).
- Estimated prompt tokens against model context limits.

Suggested complexity levels:

- Low: short, single-flow story; prefer a lower-cost fast model.
- Medium: normal user story; prefer a balanced model.
- High: long, multi-role, security, integration, or non-functional-heavy story; prefer a high-quality model.

Routing rules must be configurable rather than hard-coded:

1. If user explicitly requests a model and policy allows it, validate provider/model enabled and context fit.
2. Otherwise score complexity and choose a primary model for that tier.
3. Filter unavailable, disabled, and context-incompatible candidates.
4. Construct an ordered fallback chain.
5. Record routing reason and fallback decisions.

A complexity classifier can initially be deterministic. Introduce an LLM-based classifier only if deterministic rules are insufficient; never have the classifier itself consume user secrets or require provider fallback complexity.

## 8. Fallback Decision Matrix

Fallback is only for eligible failures:

| Failure | Action |
|---|---|
| 429 or quota/rate-limit error | Retry according to Retry-After/backoff; temporarily penalize/circuit-break provider; continue to next eligible model/provider after configured threshold |
| 401/403/configuration/invalid key | Do not retry; mark configuration unhealthy; continue only if policy allows; never leak secret |
| 404/model-not-found or unsupported model | Mark model unavailable; remove from chain for configured TTL; continue |
| 5xx/timeout/network | Retry bounded times if idempotent; circuit-break repeated failures; continue |
| Context limit exceeded | Do not automatically send the same payload to the next model blindly; select a model with sufficient context or compact/split/rewrite within policy |
| Invalid JSON/schema/structured output | Retry once on same model with corrected output-format instruction; if still invalid, try next model according to fallback policy |
| Safety/content policy | Surface appropriate non-secret error and do not silently switch when policy or tenant constraints require the same content handling |
| All candidates fail | Return 502/503 depending on upstream vs. server state, include safe `errorCode`, `requestId`, and retry guidance; optionally document static UX fallback behavior |

Fallback correctness rules:

- Never retry non-idempotent? Generation is retryable only with the same logical request ID and deduplication policy.
- Backoff must include jitter and respect Retry-After.
- A fallback to a cheaper model must not silently discard required quality constraints.
- Context overflow should prefer a larger-context model or a bounded prompt compression phase, then fall back.
- Provider/model circuit state must be local, observable, and reset safely.
- Final fallback must not claim success if no provider result was obtained.

## 9. Context-Window Processing

Do not use character count as a token limit. Implement a provider/model-aware token estimation layer:

- Use provider/model metadata and an available tokenizer if reliable.
- Store a safety margin for system prompt, response schema/JSON overhead, provider format overhead, and requested output.
- If estimated input exceeds model limit:
  1. Try a larger-context eligible model.
  2. Apply bounded, deterministic summarization/compression only if enabled.
  3. Preserve story title and acceptance criteria; never silently drop acceptance criteria.
  4. Preserve trace/audit of original and compacted lengths.
  5. Continue only if required fields remain.
- Provider-reported context errors are authoritative for that call and should trigger a context fallback.
- Unit tests must cover exact-limit, overflow, and compression edge cases.

## 10. APIs

### Existing

- `GET /api/health`
- `GET /api/jira/config`
- `POST /api/jira/connect`
- `POST /api/generate-tests`

### Proposed additions/changes

- `GET /api/models`
  - Returns allowlisted enabled models/providers and routing tiers.
  - Never returns secrets.
- `GET /api/health/ready`
  - Readiness includes essential configuration and optional persistence/provider checks.
- `GET /api/health/live`
  - Process liveness.
- `GET /api/metrics`
  - Prometheus/OpenMetrics, or protected/exporter endpoint if chosen.

Generation request should be backward compatible by accepting existing fields and optional fields:

```text
preferredProvider?: string
preferredModel?: string
routingMode?: "auto" | "specific"
allowFallback?: boolean
complexityOverride?: "low" | "medium" | "high"
```

The request policy must reject conflicting or unauthorized choices rather than silently overriding. If specific selection is unavailable, it may fall back only if `allowFallback` is true and policy permits.

Generation response should preserve existing fields and add optional safe metadata:

```text
cases
model
provider
attempts?
routingReason?
fallbackUsed?
requestId
promptTokens
completionTokens
```

Do not expose provider stack traces or raw API responses. Standardize errors:

```text
{
  error: { code, message, retryable, requestId, details? }
}
```

Status guidance:

- 400 validation.
- 401/403 Jira/provider credential policy.
- 429 application/provider throttling, with Retry-After if appropriate.
- 502 upstream provider/Jira failure.
- 503 unavailable/readiness/fallback exhausted.
- 504 upstream timeout.

## 11. Database Structure

No database is currently present. For enterprise use, PostgreSQL is recommended. SQLite may be appropriate for a local/single-instance MVP if persistence and concurrency constraints are acceptable. The implementation must choose and document one before coding; do not introduce both as runtime stores.

Recommended data domains:

### `generation_requests`

- `id`/UUID, `correlation_id`
- user/story identifier or anonymous subject, if authentication exists
- normalized request hash
- complexity, routing mode/reason
- requested provider/model
- final provider/model
- status
- timestamps
- prompt/completion/total tokens
- latency

### `model_attempts`

- attempt ID/request ID
- provider/model
- attempt sequence
- outcome/error code
- retryable flag
- latency
- token usage
- context overflow/retry/fallback reason
- timestamps

### `provider_health`

- provider/model
- circuit state
- consecutive failures
- open/until timestamps
- last success/failure
- rolling status window

### `prompt_runs` or audit summary (optional)

- prompt/template version
- request hash
- response hash/schema validation outcome
- no raw sensitive prompt by default

### `jira_stories` cache (optional)

- Jira issue key/project
- summary/description/acceptance criteria hash/text with retention policy
- fetched/updated timestamps
- no Jira API token

Secrets must remain in a secret manager/environment, never database tables. If database persistence is deferred, in-memory only health/circuit state should be explicitly documented as not shared across instances.

## 12. Processing Flow

1. RequestContext middleware assigns request ID and starts timing.
2. Zod validates and normalizes generation request.
3. GenerationService loads provider/model policy.
4. PromptService builds versioned system/user prompts.
5. RoutingService calculates complexity and candidate chain.
6. TokenEstimator performs provider/model context preflight.
7. Resilient executor invokes LangChain ChatModels in sequence.
8. Provider adapter normalizes provider errors.
9. Output parser/structured validation checks JSON/schema.
10. If retryable output/provider failure occurs, fallback executor applies policy.
11. GenerationRepository/audit service records non-sensitive operational metadata.
12. Route returns normalized response or standardized error.

Jira flow should remain:

1. Validate Jira configuration.
2. Authenticate to Jira.
3. Discover acceptance-criteria field.
4. Fetch stories safely.
5. Normalize Atlassian rich text.
6. Return a provider-neutral story shape.

## 13. Prompt and Structured Output Plan

- Move system prompt and prompt builder into versioned prompt modules.
- Include a prompt version in audit metadata.
- Use LangChain `ChatPromptTemplate` and a structured-output mechanism supported by the selected packages.
- Preserve a Zod schema as an application invariant even if provider-native structured output is used.
- The route must not trust provider JSON solely because the model claimed it was structured.
- Parse and validate output twice if necessary: provider wrapper plus Zod.
- Use repair attempts narrowly; do not accept arbitrary text.
- Include no secrets or Jira tokens in prompts.

## 14. Configuration and Environment

Add/validate (names may be adjusted to existing conventions):

```text
PORT
CORS_ORIGIN
NODE_ENV
GROQ_API_KEY
GROQ_MODEL
OPENAI_API_KEY
OPENAI_MODEL
ANTHROPIC_API_KEY
ANTHROPIC_MODEL
LLM_DEFAULT_COMPLEXITY
LLM_ALLOW_FALLBACK
LLM_REQUEST_TIMEOUT_MS
LLM_MAX_ATTEMPTS
LLM_RETRY_MAX_ATTEMPTS
LLM_CONTEXT_SAFETY_MARGIN
JIRA_API_BASE
JIRA_EMAIL_ID
JIRA_API_KEY
DATABASE_URL (if enabled)
LOG_LEVEL
OTEL_EXPORTER_OTLP_ENDPOINT (if enabled)
```

Startup should fail clearly for invalid/unsafe configuration. Provider keys should be optional only if that provider is disabled or fallback policy does not require it. Secret values must never be logged.

## 15. Validations

### Request validation

- Required story title and acceptance criteria.
- Bounded field lengths.
- Optional model/provider allowlist.
- Reject invalid routing combinations.
- Limit payload size already controlled at Express level.

### Model/policy validation

- Provider enabled and key present.
- Model exists in catalog and provider package.
- Model supports configured context/output requirements.
- Fallback chain contains enabled distinct candidates.
- no duplicate/cyclic fallback IDs.

### Response validation

- Valid JSON.
- Zod schema.
- Unique test-case IDs.
- Non-empty steps/results.
- Bounded array/count.
- Safe normalized text.

## 16. Logging

Use structured JSON logs for production:

- `requestId`, route, status, duration.
- provider/model, routing reason, attempt count, fallback used.
- error code/category, retryability.
- token usage and estimated/actual context.
- Jira issue key for operational context only with agreed privacy policy.

Never log:

- API keys/tokens.
- Authorization headers.
- Raw secrets or environment dumps.
- Full sensitive stories/prompts unless explicitly approved and protected.

## 17. Error Handling

- Central Express async error adapter.
- Typed application, provider, context, timeout, parsing, and validation errors.
- Provider errors normalized at the provider boundary.
- Safe 4xx vs. upstream 5xx/502/503/504 status mapping.
- Global 404 and error middleware.
- No broad catch-and-success-shaped fallback.
- Response should distinguish “fallback exhausted” from “invalid user input”.

## 18. Monitoring and Observability

Metrics:

- generation request count and duration.
- success/error count by code/provider/model.
- fallback count and reason.
- 429 count and Retry-After outcomes.
- context overflow count.
- circuit-open count/duration.
- token usage/cost if available.
- Jira request duration/failure count.

Logs and traces:

- W3C trace/request correlation.
- A trace for route → routing → provider attempt(s).
- Provider attempt spans with sanitized attributes.
- Prompt/template version.
- No prompt/key payload in default telemetry.

Health:

- liveness: process.
- readiness: configuration and required persistence.
- optional provider checks must be timeout-bounded and not create surprise paid calls or use secret values.

Dashboards/alerts:

- error/fallback rate.
- p95/p99 latency.
- 429 ratio.
- context overflow.
- zero-success provider state.
- cost/token spikes.
- Jira failures.

## 19. Security and Resilience

- Keep API keys server-side.
- Validate Jira HTTPS/host policy.
- Apply rate limits to public generation/Jira endpoints.
- Limit concurrent provider calls.
- Bound timeouts and payload sizes.
- Consider SSRF protections for Jira base URL.
- Redact sensitive fields in logs.
- Define secret rotation procedure.
- Apply tenant authorization before persistence or Jira operations if authentication is later added.

## 20. Database and State Implementation Guidance

If persistence is included:

- Use migrations, not runtime schema mutation.
- Store minimal necessary audit metadata.
- Encrypt or isolate sensitive story text according to policy.
- Set retention/deletion policy.
- Use repository interfaces so the route/service does not know SQL.
- If not included in MVP, explicitly document that health/circuit state is process-local and not HA-correct.

## 21. Testing and Acceptance Criteria

Test categories:

- Unit: complexity routing, token/context fit, error classification, retry/backoff, circuit breaker.
- Adapter: provider construction and normalized responses/errors using mocks.
- Prompt/output: prompt versions and Zod parsing.
- Route: backward-compatible success and standardized errors.
- Integration:
  - OpenAI selected when policy chooses it.
  - Anthropic selected/fallback works.
  - Groq remains functional.
  - 429 triggers Retry-After/backoff and fallback.
  - Provider unavailable triggers fallback.
  - Context overflow selects larger-context/compaction route.
  - invalid structured output retries/invalid final output.
  - all providers fail produces safe 503/502.
- Jira: rich-text normalization and current failure behavior.
- Resilience: timeouts, concurrency, circuit open/reset.

Acceptance criteria:

- Existing request/response behavior remains compatible or a breaking change is explicitly approved.
- No secret is returned/logged.
- Switching is verified for complexity, 429, availability, and context overflow.
- Fallback only follows policy and reports safe metadata.
- Final provider output passes Zod.
- Backend build/typecheck and focused tests pass.

## 22. Backend Phase Plan

### Phase 0: Baseline and decisions

- Capture existing API behavior and environment.
- Choose PostgreSQL/SQLite/no database.
- Choose structured logging/metrics/tracing stack.
- Inventory current .env names and provider account constraints.
- Record a package compatibility matrix after `npm view`.

Exit: baseline tests and architecture decisions approved.

### Phase 1: Configuration and foundation

- Add typed env validation and startup checks.
- Centralize request correlation and structured errors.
- Add health/readiness routes.
- Add test harness and logging baseline.

Exit: backend starts safely and misconfiguration fails predictably.

### Phase 2: Provider-neutral LangChain foundation

- Add LangChain dependencies.
- Create model catalog and provider-neutral types.
- Build Groq/OpenAI/Anthropic adapters.
- Replace direct Groq coupling incrementally.

Exit: each adapter invokes its provider through LangChain and normalizes errors.

### Phase 3: Prompt and structured output

- Extract prompt version modules.
- Build ChatPromptTemplate.
- Implement JSON/structured-output and Zod validation.
- Add bounded repair retry.

Exit: valid provider output satisfies application schema; invalid output is handled safely.

### Phase 4: Routing

- Implement complexity scoring and routing policy.
- Add allowlisted specific-model selection.
- Add context preflight and larger-context candidate selection.

Exit: complexity policy is deterministic, testable, and auditable.

### Phase 5: Resilience and fallback

- Implement timeout/retry/backoff.
- Normalize 429/context/availability errors.
- Implement fallback chain and circuit breaker.
- Add provider-health state/persistence choice.

Exit: required switching conditions pass integration tests.

### Phase 6: APIs and persistence/audit

- Preserve existing APIs and add model/health endpoints.
- Add optional database migrations/repositories.
- Store minimal run/attempt metadata if approved.

Exit: API contract and persistence match plan.

### Phase 7: Observability

- Add structured logs/metrics/traces.
- Add dashboards/alerts/runbooks.
- Verify secret redaction.

Exit: operations can identify routing/fallback/provider failures.

### Phase 8: Hardening and cutover

- Security review, load tests, provider failure tests.
- Add provider feature-flag/cutover controls.
- Canary Groq direct compatibility to LangChain.
- Remove direct Groq client only after acceptance.

Exit: phased cutover and rollback complete.

## 23. Backend-to-Frontend Contract Handoff

Frontend planning should consume these backend guarantees:

- Existing `POST /api/generate-tests` remains usable.
- Optional routing fields have a documented allowlist.
- Model catalog response contains only safe display/provider/status fields.
- Response includes provider/model/fallback metadata only if approved.
- Error payload is stable and has `code`, `message`, `retryable`, and `requestId`.
- Health/model APIs define loading and unavailable UI states.

## 24. Backend Integration Tasks with Frontend

These tasks belong to the cross-system integration phase and are repeated at the appropriate level in the frontend plan:

1. Freeze backward-compatible API/response/error schemas.
2. Add model catalog endpoint or mock contract.
3. Implement CORS/environment alignment.
4. Integrate generation routing fields.
5. Surface provider/model/fallback metadata.
6. Map standardized backend errors to frontend states.
7. End-to-end test complexity, fallback, 429, unavailable-provider, context-limit, and all-provider-failure flows.
8. Verify no secret/model infrastructure details are exposed.

