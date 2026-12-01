# SAHAJ Deployment Preparation Report

**Date:** 2026-12-01  
**Status:** Local preparation checks complete; Render deployment is blocked
pending a verified private-access architecture and production security setup.

## Executive summary

- **Automated tests:** `npm test` passed: 100 passed, 0 failed, 0 skipped.
- **Dependency audit:** `npm audit --audit-level=moderate` found 0
  vulnerabilities.
- **Production build:** Not available. `npm run build` was attempted and
  exited with “Missing script: build.” `package.json` has no build script or
  bundler; SAHAJ serves frontend ES modules and assets directly from Node.
  **No production build success is claimed.**
- **Local production-mode smoke test:** frontend and static CSS returned HTTP
  200; `/api/health` returned `status: ok`; a valid AI request reached the
  backend and returned the expected HTTP 503 `ai_not_configured`.
- **Messaging:** Not configured; health reported `messagingConfigured: false`.
- **Responsive layout:** Fresh cache-busted browser sweep passed 91
  route/width combinations across 13 actual CSS widths and seven screens with
  no horizontal overflow.
- **Secrets:** `.env` is absent, ignored, and not tracked. No credential-like
  values were found in tracked files by the credential-pattern scan.
- **Hosting target:** Render selected. The requested model is a public web
  service with private/protected backend access. The user selected an external
  identity gateway plus Render-origin restriction as the intended control;
  neither has been configured or verified. No Render account authorization or
  deployment was performed.
- **Deployment:** Not performed. Production authentication/TLS/network
  controls are not configured, and the proposed public-service/private-backend
  boundary has not been implemented or verified. The direct Render origin must
  not bypass the access boundary.
- **Public URL:** None. No deployment was performed.

## Verification details

| Area | Result |
|---|---|
| Automated tests | Passed: 100 passed, 0 failed, 0 skipped |
| Dependency vulnerabilities | 0 reported by npm audit |
| Production build | Attempted `npm run build`; unavailable because no `build` script or bundler is configured |
| Environment template | `.env.example` lists AI, Twilio, CORS, timeout, rate-limit, webhook, and opt-out settings |
| Local environment | `.env` absent, ignored, and untracked; provider credentials unavailable |
| API connectivity | Local `GET /api/health` returned HTTP 200; valid AI request returned expected 503 because provider is not configured |
| Frontend/backend serving | Production-mode root and static CSS returned HTTP 200; browser same-origin health request returned HTTP 200 |
| Live AI | Blocked: no OpenAI key; endpoint safely returned `503 ai_not_configured` |
| Messaging | Blocked: health reported `messagingConfigured: false`; no live sends or callbacks attempted |
| Responsive checks | Fresh cache-busted browser sweep: 13 actual CSS widths × seven screens = 91 checks; no overflow |
| Secret tracking | `.env` not tracked, ignored; credential-pattern scan found 0 matches in tracked files |
| Production access controls | **Blocker:** no application authentication or verified production access boundary |
| TLS / security headers | **Blocker:** no deployed TLS edge or production headers were configured or verified |
| Hosting provider | Render selected; no account authorization or service created |
| Private access architecture | Blocked: external identity gateway and Render-origin restriction selected but not configured or verified; current app serves UI and API from one Node service |
| Live website / logs / workflows | Not applicable: no deployment exists |

### Local production-mode smoke test

Started the existing Node server with `NODE_ENV=production` on local port 8081,
then stopped it after testing:

- `GET /` → HTTP 200
- `GET /api/health` → `{"status":"ok","aiConfigured":false,"messagingConfigured":false}`
- `POST /api/ai/chat` with valid input → HTTP 503, `{"error":"ai_not_configured"}`

This verifies local serving and API reachability only. It is not a production
security or live-provider test.

## Deployment blockers

The [production security audit](./PRODUCTION-SECURITY-AUDIT.md) documents that
AI and outbound messaging routes do not authenticate application users. CORS,
rate limits, consent/recipient allowlists, and browser confirmation do not
authenticate API callers.

**Do not expose SAHAJ or these APIs to the public internet or untrusted users
until proper production authentication, authorization, TLS, and network access
controls are designed, configured, and verified.** This report does not
recommend bypassing those protections or placing a secret in frontend code.

The user selected Render and requested a public web service with
private/protected backend access. Render private services are not reachable
from browsers on the public internet. SAHAJ currently serves its frontend and
API routes from the same Node service, so a browser-usable deployment needs a
verified access boundary that protects API requests and prevents bypass
through the service's direct origin, or a separately designed
frontend/backend deployment with an authorized gateway. The user selected an
external identity gateway plus Render-origin restriction, but neither has
been configured or independently verified. Deployment is paused until this
is complete. No authentication middleware or trusted-proxy option was added.

Provider credentials must be entered directly into the hosting provider's
server-side secret manager, not sent in chat or committed to the repository.
Twilio deployment additionally needs a configured sender, opted-in and
allowlisted test destination, public HTTPS webhook URL, and verified callbacks.

## Hosting preparation (after security controls are ready)

Render was selected. No Render account authorization or service configuration
was performed. After the private-access architecture is confirmed, the
project declares Node.js `>=20`, provides a `package-lock.json`, and uses:

- Render runtime: Node.js 20 or newer.
- Build/install command: `npm ci` (dependency installation only; it is not a
  frontend production build).
- Start command: `npm start`.
- Application port: use Render's provided `PORT`.
- Health check path: `/api/health`.
- Set `CORS_ORIGINS` to the exact approved browser origin(s); do not use a
  wildcard as an access-control substitute.
- Set AI/Twilio credentials only in the Render dashboard's server-side
  environment/secret settings. Do not copy credentials into frontend
  variables or source.
- A Render private service can only be reached by services on Render's
  private network, not directly by browsers. Do not deploy the current
  unauthenticated API as a public web service.
- Before a public web service is considered, configure the selected external
  identity gateway and ensure the direct Render hostname cannot bypass it.
  Test both the protected browser flow and direct-origin denial before routing
  user traffic.

Before any public release, configure and verify the host's authentication
boundary, private backend reachability, TLS, trusted origins in `CORS_ORIGINS`,
production logging policy, health checks, and any durable storage required for
messaging/idempotency. See Render's official
[web service](https://render.com/docs/web-services) and
[private service](https://render.com/docs/private-services) documentation.
Provider-specific deployment steps should be finalized only after the secure
deployment architecture and account authorization are ready.

## Post-deployment verification still required

No live checks were performed because nothing was deployed. After deployment
and authorization, verify the live site over HTTPS, important reminder and
privacy workflows, authenticated AI behavior with a configured key, messaging
only with a real opted-in test account, webhook signatures and status updates,
provider/host logs, and the final public URL. Report any blocked workflows
without presenting an unverified URL as successful.
