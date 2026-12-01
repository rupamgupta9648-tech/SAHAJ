# SAHAJ Production Security Audit

**Audit date:** 2026-12-01  
**Scope:** Backend/API security, browser data handling, dependency state, error
and logging behavior, and production deployment caveats.

## Executive summary

- **Critical findings:** None.
- **High findings:** None.
- **Medium finding:** API endpoints lack application authentication. This is
  documented, not remediated. Public exposure is prohibited until proper
  production authentication and infrastructure controls are configured and
  verified. No authentication option has been implemented.
- **Dependency audit:** `npm audit --audit-level=moderate` found 0
  vulnerabilities.
- **Automated tests:** `npm test` passed 100 tests, with 0 failures and 0
  skipped tests.

## Findings

| # | Severity | File | Lines | Vulnerability | Confidence |
|---|----------|------|-------|---------------|------------|
| 1 | 🟡 MEDIUM | server/app.js, server/messagingRoutes.mjs | 144, 87, 105 | AI chat, outbound send, and delivery-status routes do not authenticate application users. Public callers could invoke paid AI requests or request messages to allowlisted, opted-in recipients, causing provider charges or unwanted messages. | 10/10 |

### Finding 1 — API endpoints lack application authentication (not implemented)

The outbound message, delivery-status, and AI chat routes are unauthenticated.
The UI confirmation is client-side and does not stop callers from constructing
direct requests. Recipient allowlists, consent checks, request validation, and
rate limits constrain abuse but do not establish caller identity. CORS is not
authentication; non-browser clients are not restricted by browser CORS
enforcement.

If these endpoints are publicly reachable with provider credentials enabled,
an arbitrary caller can consume AI quota and request messages to configured
allowed recipients. The server does not allow sending to arbitrary numbers.

**Production requirement:** Do not expose SAHAJ or its API endpoints to
untrusted users or the public internet until proper production authentication,
authorization, TLS, and network access controls are designed, configured, and
verified. No application authentication has been implemented. Never put a
shared API secret in frontend JavaScript.

## Review by area

| Area | Result |
|---|---|
| API key protection and environment configuration | Pass. Provider credentials are read server-side from environment variables; `.env` is ignored and `.env.example` contains placeholders. No keys are embedded in frontend code. |
| Authentication and authorization | Finding 1 remains. No built-in accounts, application authentication, or per-account data model exists. |
| Input validation | Pass. Chat and message payloads are validated and size-limited; webhook payloads and statuses are normalized before processing. |
| Rate limiting | Pass with deployment caveat. AI, message send, and webhook paths have limits. Limits do not authenticate callers, and proxy/IP configuration must be reviewed for the deployment. |
| CORS | Pass with deployment caveat. Configured origins are exact and methods/headers are constrained. CORS is not an access-control substitute for authentication. |
| Webhook security | Pass. Twilio callbacks validate the provider signature against the configured canonical public URL; callbacks are rate-limited and normalized. Live provider behavior was not tested. |
| User privacy and data isolation | Pass for the documented local-first model. Reminders, preferences, and history remain in browser LocalStorage and are not account-scoped. The application has no accounts, so there is no server account isolation. Browser-profile access and local data exposure remain limitations. |
| XSS | No confirmed exploitable issue. Dynamic UI values use HTML escaping and/or text APIs. A Content Security Policy is not configured; this is a defense-in-depth opportunity. |
| Dependencies | Pass. Full `npm audit --audit-level=moderate` found 0 vulnerabilities at audit time. Deploy with the lockfile (`npm ci`) and keep dependencies updated. |
| Sensitive logs and error responses | Pass. Reviewed logs do not expose credentials or message content; API failures return normalized safe errors rather than provider secrets. |
| Production configuration | Deployment caveat. `server/index.js` starts a plaintext HTTP listener and does not configure TLS or security headers. No deployed topology was provided, so plaintext production exposure is not confirmed. Terminate TLS at a trusted edge and configure applicable security headers there before public deployment. |

## Validation performed

- `npm audit --audit-level=moderate`: 0 vulnerabilities.
- `npm test`: 100 passed, 0 failed, 0 skipped after removing the accidentally
  selected authentication option.
- Reviewed API validation, CORS, rate limits, webhook verification, message
  consent/allowlisting, response normalization, client-side escaping, environment
  files, logs, and deployment entrypoint.

Tests use local mocks for provider integration. They do not prove live Twilio
or AI provider behavior, production TLS/network configuration, or application
authentication. No external credentials or production deployment were
available for this audit.

## Remaining production risks and limitations

1. Public exposure is prohibited until proper production authentication,
   authorization, TLS, and network access controls are configured and verified.
2. Terminate TLS at a trusted edge; the Node entrypoint itself serves HTTP.
   Configure CSP and other appropriate security headers at that edge.
3. Browser LocalStorage is not encrypted by the app and has no account-level
   isolation or cross-device synchronization.
4. Provider integration was tested with mocks only; external credentials and
   approved account configuration are required for live verification.
