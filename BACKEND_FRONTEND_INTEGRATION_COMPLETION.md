# Backend/Frontend Integration Smoke-Test Completion

## Local Smoke Tests

- Backend dev server started on port 8090.
- Backend liveness returned `alive`.
- `/api/models` returned Groq, OpenAI, and Anthropic catalog entries.
- CORS preflight for `http://localhost:5173` returned HTTP 204.
- Frontend Vite dev server started on port 5173.
- Frontend root returned HTTP 200.
- Both temporary dev servers were stopped after validation.

## Contract Checks

- Frontend API default base URL matches backend port.
- `/api/models` is consumed by the frontend typed catalog hook.
- Generation routing fields are represented in frontend types/request payload.
- Generation response metadata types align with backend routing/fallback fields.
- Standardized/nested and legacy string error payloads normalize in the frontend.

## Live/Condition Gate Not Completed

The following require approved provider credentials/accounts and controlled live test runs:

- Groq/OpenAI/Anthropic live smoke calls.
- Complexity routing evidence.
- Live 429/Retry-After behavior.
- Provider availability/model-not-found behavior.
- Provider-reported context overflow behavior.
- All-provider fallback exhaustion.
- Canary/cutover and rollback.

No live paid LLM calls were made during integration smoke testing.

## Next

Obtain approval for this integration smoke phase, then execute live provider-condition and canary testing if credentials and environments are approved.
