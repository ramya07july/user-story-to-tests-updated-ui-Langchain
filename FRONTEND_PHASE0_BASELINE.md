# Frontend Phase 0 Baseline

## Status

Frontend Phase 0 is an assessment and planning gate. No frontend code or dependency changes have been made.

## Baseline

- React 18 and Vite.
- Main workflow in `frontend/src/App.tsx`.
- API calls in `frontend/src/api.ts`.
- Contracts in `frontend/src/types.ts`.
- Existing Jira configuration, Jira story selection, story form, test-case generation, and test-case expansion workflows.
- Frontend API base URL defaults to `http://localhost:8090/api`.
- No model/provider selection or routing/fallback metadata UI currently identified.

## Backend Contract Available

- Existing `/api/generate-tests` is backward compatible at the route level.
- `/api/models` provides safe provider/model catalog and enabled/context-class metadata.
- Generation response includes provider/model/routing/fallback metadata and request ID.
- Standardized exhausted-fallback errors are available with `code`, `message`, `retryable`, and `requestId`.
- Backend no-secret browser payload requirement remains mandatory.

## Frontend Phase 0 Decisions Needed

Recommended:

1. Specific model selection: user-visible advanced control, enabled only by allowlist.
2. Default: automatic routing.
3. Fallback: user-visible toggle plus backend default.
4. Metadata: provider/model/fallback in collapsible generation details.
5. State/query: keep local React state initially; add React Query only if justified.
6. Test tooling: Vitest + React Testing Library for component/unit tests.

## Exit Criteria

- Current frontend behavior is captured.
- Backend/frontend API contract assumptions are identified.
- UX choices require explicit approval before frontend implementation.
