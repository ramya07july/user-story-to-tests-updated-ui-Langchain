# Backend Phase 4 Completion

## Scope Completed

Backend Phase 4 (routing and context preflight) is implemented:

- Deterministic low/medium/high complexity scoring.
- Automatic provider preference by complexity.
- Optional specific provider/model selection allowlists.
- Configured model context limits in the catalog.
- Estimated input-token preflight.
- Routing decision reason and final provider/model metadata.
- `/api/generate-tests` uses the provider-neutral registry instead of the legacy Groq-only client.
- One bounded invalid-output repair remains provider-neutral.
- `allowFallback` is accepted in the API but fallback behavior is deferred to Phase 5.

## Automatic Routing Defaults

- Low: Groq, then OpenAI, then Anthropic.
- Medium: OpenAI, then Groq, then Anthropic.
- High: Anthropic, then OpenAI, then Groq.

The first enabled candidate that fits the estimated input context is selected.

## Files Added or Changed

- `backend/src/services/routingService.ts`
- `backend/src/llm/responseParser.ts`
- `backend/src/llm/types.ts`
- `backend/src/llm/modelRegistry.ts`
- `backend/src/routes/generate.ts`
- `backend/src/schemas.ts`
- `backend/test/routing.test.ts`

## Validation

- Backend TypeScript typecheck: passed.
- Backend build: passed.
- Vitest: 4 test files, 16 tests passed.
- Low/medium/high routing tests passed.
- Specific-provider tests passed.
- Unavailable-specific-provider test passed.
- Context-limit rejection test passed.
- Production dependency audit: 0 vulnerabilities.

No live paid provider calls were made for Phase 4 validation.

## Phase 4 Limitations

- 429 retry/fallback orchestration is not implemented.
- Provider availability/circuit breaker state is not implemented.
- Context overflow reported by a provider is not yet handled dynamically.
- Prompt compaction/splitting is not implemented.
- Fallback metadata is currently `false` because fallback is deferred.

## Next Phase

Backend Phase 5 (resilience and fallback):

- Retry/backoff and Retry-After handling.
- Provider-error normalization.
- 429, availability, timeout, 5xx, and context-overflow classification.
- Ordered fallback chain.
- Circuit breaker/provider health.
- Safe fallback-exhausted responses.
