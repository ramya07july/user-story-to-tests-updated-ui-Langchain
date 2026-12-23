# Backend Phase 0 Baseline

## Status

Phase 0 is complete as an assessment and planning gate. No application code or dependency manifest changes have been made.

## Repository and Runtime Baseline

- Backend: Express 4, TypeScript, Zod, dotenv, CORS, and node-fetch.
- Frontend: React 18 and Vite.
- Backend TypeScript target/module: ES2022/CommonJS.
- Backend typecheck: passed.
- Backend build: passed.
- Runtime observed: Node.js v26.13.0.
- npm observed: 11.20.0.
- No project test files were found under `backend/src` or the backend test areas.
- No LangChain packages are currently declared or locked in the backend/package lock baseline.
- The workspace root is not reported as a Git repository in the available environment context.

## Current Backend API/Behavior

- `GET /api/health`: process status response.
- `GET /api/jira/config`: Jira base URL, email, and configuration status.
- `POST /api/jira/connect`: Jira credential check and story retrieval.
- `POST /api/generate-tests`: request validation, prompt construction, direct Groq call, JSON parse, Zod response validation.

Current Jira behavior is environment/configuration driven and retrieves up to 50 stories.

## Current Architecture Observations

1. Groq provider logic is coupled in `backend/src/llm/groqClient.ts`.
2. Generate routing and fallback do not exist.
3. Provider errors are not normalized centrally.
4. Context-window estimation/preflight does not exist.
5. Structured logging, metrics, distributed tracing, and request correlation are not present.
6. The application has no identified database/persistence layer.
7. Express 404/error handling and route behavior are simple and need a controlled refactor.
8. The repository currently relies on direct environment variables for Jira and Groq.

## Security Gate

The repository `.env` contains credential-like values. They must not be copied into documentation, logs, screenshots, source, or planning examples.

Recommended immediate actions:

1. Rotate/revoke any exposed Groq/Jira credentials.
2. Replace repository `.env` usage for real credentials with a secure local secret method or deployment secret manager.
3. Confirm `.env` and other secret-bearing files are ignored and never committed.
4. Before code work, inventory Git history separately if this repository or a remote has previously committed secrets.

This Phase 0 report intentionally does not repeat or verify any secret values.

## Package Compatibility Gate

Registry metadata observed on 2026-12-23:

| Package | Registry version | Node engine | Peer requirement |
|---|---:|---|---|
| `@langchain/core` | 1.5.7 | >=20 | - |
| `@langchain/openai` | 1.9.1 | >=22 | `@langchain/core@^1.5.7` |
| `@langchain/anthropic` | 1.6.12 | >=20 | `@langchain/core@^1.5.7` |
| `@langchain/groq` | 1.3.4 | >=20 | `@langchain/core@^1.1.30` |
| `langchain` | 1.6.14 | >=20 | `@langchain/core@^1.5.7` |

The current runtime meets the observed package engine requirements. Exact versions must be revalidated at implementation start because registries and peer constraints can change.

The backend currently uses Zod 3.x, while the package registry reports Zod 4.6.7. Zod upgrade compatibility must be checked rather than assumed. LangChain structured-output integration should be validated against the installed provider packages and chosen Zod major version.

## Recommended Phase 0 Decisions

These are recommendations, not assumptions to be implemented without approval:

1. **Database:** Start without a mandatory application database for MVP routing/fallback. Use process-local state initially only if explicitly accepted, and document that it is not horizontally consistent. Add PostgreSQL in a later backend phase if generation audit/HA provider-health persistence is required.
2. **Observability:** Pino structured logs, OpenTelemetry traces/OTLP, and Prometheus/OpenMetrics if an existing platform is not prescribed.
3. **Testing:** Vitest for unit/integration tests, with Supertest for Express routes.
4. **Configuration:** typed environment validation and a deployment secret manager; repository `.env` remains local-only and `.env.example` contains names/placeholders only.
5. **Node policy:** require Node 22+ because `@langchain/openai` observed by Phase 0 metadata requires Node >=22.
6. **Package policy:** pin tested exact versions in package manifests/lockfile and verify peer compatibility during Phase 2 rather than assuming “latest” remains compatible.

## Phase 0 Exit Criteria

- Baseline build/typecheck is reproducible.
- API baseline is identified.
- Package/runtime compatibility gate is identified.
- Security exposure is identified and treated as a release gate.
- Infrastructure/testing choices require explicit approval.

## Required Approval Before Backend Phase 1

Please approve or change:

- Database approach.
- Observability stack.
- Test runner.
- Secret-management approach.
- Node minimum version.
- Package policy.

Backend Phase 1 should not begin until these choices are approved.
