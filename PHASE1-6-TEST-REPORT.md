# SAHAJ Phases 1–6 End-to-End Test Report

**Test date:** 2026-12-01  
**Project root:** `/Users/ritikasaklan/SAHAJ`  
**Scope:** Existing automated tests, browser smoke tests, local development and
production-mode startup, responsive layout, and local performance checks.

## Executive summary

- **Automated tests: 96 passed, 0 failed, 0 skipped.**
- **Live local checks:** app navigation, reminder create/edit/complete/delete,
  narrow-screen layout, health endpoint, production-mode static serving, and
  health response passed.
- **Fix during audit:** the header overflowed horizontally on narrow screens.
  At a 312 CSS-pixel viewport, the document was 430 pixels wide. A narrow
  viewport header-wrap rule was added; the five checked app routes now have no
  horizontal overflow at 312 pixels, and Preferences has none at 256 pixels.
- **External checks blocked:** no AI or Twilio credentials/provider account were
  configured. Real AI responses, SMS/WhatsApp delivery, external webhook
  round-trips, and physical microphone/speaker behavior were not exercised.

## Passed

### Phase 1 — Core app, navigation, UI, and voice

- Automated screen rendering tests cover the supported languages and main app
  screens.
- Browser smoke checks opened Home and navigated to Reminders and the Phase 5
  screens.
- Voice recognition and synthesis behavior, speech errors, duplicate transcript
  handling, and spoken responses were tested with mocked browser APIs.
- The browser Home screen rendered its greeting and voice control.

### Phase 2 — Reminder workflows and storage

- Automated tests cover reminder validation, date/time validation, duplicate
  prevention, CRUD, completion, reopening, delete/undo, and persistence across
  store instances.
- Browser smoke test created a uniquely named reminder, reloaded the page to
  confirm persistence, edited it, marked it complete, and deleted it. The
  reminder was removed afterward.

### Phase 3 — AI backend, intent understanding, and fallback

- Backend tests cover health status, request validation, normalized provider
  results, missing configuration, timeouts, rate limits, invalid model output,
  body-size limits, CORS, and request throttling.
- Intent tests cover supported structured intents, English/Hindi/Hinglish
  commands, follow-ups, context expiration, uncertain destructive commands, and
  rule-based fallback when the AI request fails.
- Preference-aware AI request tests verify that reminder details and local
  reminder identifiers are not sent as personalization context.
- The local health endpoint reported `aiConfigured: false`; no live provider
  call was made.

### Phase 4 — Messaging, webhooks, delivery, and consent

- Automated tests use a fake provider to cover outbound validation, recipient
  allowlisting, consent enforcement, opt-out persistence, duplicate
  idempotency, status updates, provider failures/retries, and rate limits.
- Webhook tests cover payload validation, invalid signatures, duplicate inbound
  message handling, opt-out/help commands, and AI assistant routing.
- The local health endpoint reported `messagingConfigured: false`; no actual
  SMS, WhatsApp, or configured Twilio webhook delivery was attempted.

### Phase 5 — History, preferences, dashboard, and privacy

- Automated tests cover create/edit/complete/reopen/delete/restore/overdue
  history, migration, persistence, deduplication, searching, filters, sorting,
  dashboard totals and activity, empty state, and a 4,000-event fixture.
- Preferences tests cover defaulting, validation, persistence, language sync,
  response styles, display formats, personalization opt-in, reset, and storage
  failure behavior.
- Privacy tests cover context clearing, confirmation callbacks, history clearing
  while retaining reminder records, no legacy history repopulation, and
  explicit storage failure results.
- Browser History and Settings screens rendered expected controls and empty
  state.

### Phase 6 — Responsive behavior, performance, security, and production setup

- Browser viewport checks: Home, Reminders, History, Preferences, and Help at
  312 CSS pixels; Preferences at 256 CSS pixels; History at 1,152 CSS pixels.
  All reported `scrollWidth <= clientWidth` after the responsive fix.
- Added responsive regression tests for the mobile viewport declaration,
  narrow-header wrapping, zoom availability, and reduced-motion styles.
- A local `buildReminderDashboard` benchmark processed 20,000 events in
  approximately 6.37 ms in one run, returned 20,000 total activity events, and
  limited rendered recent events to 10. This is a local microbenchmark, not a
  production load test.
- Security-related automated checks cover strict input validation, 16 KB
  request limits, CORS allowlisting, rate limits, webhook signatures,
  idempotency, recipient consent/opt-out, and non-disclosure of message details
  in send responses.
- Confirmed `.env` is absent and ignored, `.env` is not tracked, and
  `.env.example` is present.
- Started with `NODE_ENV=production` on local port 8081: `/api/health` and `/`
  both returned HTTP 200; the health response disclosed only configured
  booleans. The response did not include `X-Powered-By`.

## Failed

| Test/check | Initial result | Resolution |
|---|---|---|
| Narrow-screen overflow | Failed: header controls extended to 430 px in a 312 px viewport. | Added a <=360 px wrapping layout for the language selector. Rechecked five routes at 312 px and Preferences at 256 px; all passed without horizontal overflow. |

**Outstanding failures:** None after the fix.  
**Final `npm test`:** 96 tests, 96 passed, 0 failed, 0 cancelled, 0 skipped.

## Blocked or not performed

- **Live AI provider integration:** blocked; `OPENAI_API_KEY` is not configured.
- **Actual SMS/WhatsApp delivery and provider callback verification:** blocked;
  Twilio credentials, approved sender configuration, recipient opt-in setup, and
  public HTTPS webhook URL are not configured.
- **Physical voice recognition/TTS:** not performed; browser API availability,
  microphone permission, and audio hardware are environment-dependent. The
  corresponding code paths were unit-tested with browser API mocks.
- **Deployed production configuration and security testing:** not performed.
  The local production-mode startup check does not verify TLS termination,
  deployment secrets, external reverse-proxy behavior, persistent multi-instance
  opt-out storage, penetration testing, or load under concurrent users.
- **Cross-browser/device matrix:** not performed; browser smoke checks used the
  provided integrated browser only.

## Files changed for this audit

- `styles/components.css` — wraps header controls at narrow widths.
- `tests/responsive.test.mjs` — guards viewport and narrow-header responsive
  rules.
- `README.md` — links this report.
- `PHASE1-6-TEST-REPORT.md` — this report.

The final worktree contained only the four audit paths listed above.
