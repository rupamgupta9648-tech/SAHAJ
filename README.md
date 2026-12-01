# SAHAJ — Voice-First Multilingual Accessibility Companion

**Tagline:** *Your Voice. Your Language. Your Independence.*

SAHAJ is a calm, voice-first accessibility web application designed for elderly users and individuals with visual or motor disabilities. It supports **Hindi (हिन्दी)**, **English**, and **Hinglish**.

## Implemented Features
- **Welcome & Language Selection Onboarding:** Spacious introduction and persistent Hindi, English, and Hinglish selection (`localStorage`).
- **Minimalist Voice-First Home Screen:** Strictly distraction-free layout centered on the SAHAJ microphone button, language selector, greeting, and 3-item bottom navigation (*Home*, *Reminders*, *Help*).
- **Voice Assistant & Multilingual Intent Parsing:** Uses the browser Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition`) when available, with honest capability detection and an accessible text/sample-phrase fallback.
- **Voice-to-AI Follow-ups:** Final speech transcripts and typed commands use the same intent recognition, local reminder action, and contextual response pipeline. Spoken follow-ups resolve against current local reminders, and confirmed replies use the existing speech synthesis player. Recognition permission, microphone, network, and unsupported-browser errors retain an accessible typed-input fallback; duplicate recognition events are ignored.
- **Conversational Reminder Intents:** Classifies create, edit, delete, search, list, date/time changes, cancellation, general conversation, and unsupported commands into structured intent/action, task, schedule, identifier, confidence, and missing-information fields. Complex English and Hinglish phrasing uses the AI service; the existing rule parser remains the offline/API-failure fallback. Uncertain destructive commands ask for clarification instead of acting.
- **Short-term Conversation Context:** Keeps a small in-memory, expiring history of reminder IDs and list results to resolve follow-ups such as “change it to 6”, “same time”, and “what else tomorrow”. It resolves references against current LocalStorage reminders, asks when multiple targets match, and does not persist the conversation history or send reminder records to the AI provider.
- **Contextual Responses:** Uses short, localized English, Hinglish, and Hindi replies for confirmations, clarifications, reminder lists, and errors. The same response text is displayed and spoken. Reminder success is announced only after the app verifies the stored change; AI-generated replies are limited to general conversation and filtered for unverified success claims.
- **Message Review & Confirmation:** Prepares spoken messages for explicit review and sends only after confirmation. The Node backend supports Twilio SMS and WhatsApp, approved recipient numbers, and provider delivery-status callbacks. Without provider setup, it reports that sending is unavailable rather than simulating delivery.
- **AI Messaging Assistant:** Routes signed, allowlisted inbound SMS and WhatsApp messages through the existing intent parser, conversation manager, reminder-operation validators, and response composer. It supports reminder creation, edits, queries, confirmations, and English/Hinglish follow-ups without giving the model access to reminder records.
- **Reminders Management:** Create reminders by voice or accessible form, edit, mark complete/upcoming, and delete with undo. Starts empty with no fake pre-populated data.
- **Reminder History Dashboard:** Shows created, completed, pending, and overdue counts from stored reminders; charts actual recent lifecycle activity and lists recent events. Search and filter activity by date, current reminder status, and category, then sort newest-first or oldest-first. The dashboard is reachable from Reminders and leaves the existing three-item bottom navigation unchanged.
- **User Preferences:** Settings let users choose English, Hindi, or Hinglish; concise or friendly confirmations; available device voice, speech speed and pitch; 12/24-hour time; date ordering; and in-app/spoken reminder alerts. Preferences are stored in the browser's LocalStorage, can be reset, and are not sent to external services. Voice choices depend on browser/device support.
- **Read Text Aloud (TTS):** Uses browser `speechSynthesis` with Play, Pause, Resume, Stop, speaking indicator, device voice selection, and adjustable reading speed.
- **Accessible Help & Guidance:** Five step-by-step guides with spoken playback (*Hear Instructions Aloud*).

## Running Locally
Install the backend dependencies, copy the example environment file, and add your
OpenAI API key to `.env`:

```bash
npm install
cp .env.example .env
```

Edit `.env` and set `OPENAI_API_KEY` to your key. Start the server and open
`http://localhost:8080` in Chrome, Edge, or Safari:

```bash
npm start
```

For development with automatic server restarts, use `npm run dev`. The backend
loads `.env` using dotenv and calls OpenAI's Responses API through the official
Node SDK. GPT-6 Luna is the default focused, cost-sensitive model. The frontend
calls the same-origin `POST /api/ai/chat` endpoint; the API key remains on the
server. Only the spoken/text command and minimal conversational flags are sent
to the provider. Reminder records remain in LocalStorage. If the key is not
configured or AI is unavailable, the frontend falls back to its rule-based
parser. The server validates command text and accepts only small conversational
flags, applies a per-IP rate limit, and rejects browser origins not listed in
`CORS_ORIGINS`.

The health endpoint is `GET /api/health`. Optional environment settings:

- `OPENAI_API_KEY`: provider API key
- `OPENAI_MODEL`: model ID (default: `gpt-6-luna`)
- `PORT`: local server port (default: `8080`)
- `CORS_ORIGINS`: comma-separated exact origins allowed for cross-origin access
- `AI_REQUEST_TIMEOUT_MS`: upstream timeout (default: `15000`)
- `AI_RATE_LIMIT_WINDOW_MS`: rate-limit window in milliseconds (default: `900000`)
- `AI_RATE_LIMIT_MAX`: requests per IP per window (default: `30`)

### Production exposure warning

The app has no user-account system or application authentication. The AI and
outbound messaging APIs are not authenticated, and CORS, rate limits, recipient
allowlists, consent checks, or browser confirmation do not authenticate a
caller. **Do not expose SAHAJ or its API endpoints to the public internet or
untrusted users until proper production authentication, authorization, TLS,
and network access controls have been designed, configured, and verified.**
Never place API or provider secrets in frontend code. Twilio webhooks use
separate provider signature verification.

## Phase 4: SMS and WhatsApp Messaging

Messaging uses the official Twilio Node SDK in the backend. Twilio is selected
because its Messages API supports both SMS and WhatsApp, provides message
status callbacks, and documents signed webhooks. Delivery is usage-based:
SMS pricing varies by destination and number type, and WhatsApp may also incur
Meta charges. Review current destination-specific pricing and account requirements, including
WhatsApp Business Platform onboarding and approved-template rules where
applicable, before enabling a sender:

- [Twilio SMS pricing](https://www.twilio.com/en-us/sms/pricing)
- [Twilio WhatsApp pricing](https://www.twilio.com/en-us/whatsapp/pricing)
- [Twilio WhatsApp setup and requirements](https://www.twilio.com/docs/whatsapp)
- [Twilio Messages API](https://www.twilio.com/docs/messaging/api/message-resource)
- [Official Twilio Node.js SDK](https://github.com/twilio/twilio-node)

To enable outbound delivery, set the relevant values in the server-side `.env`:

- `TWILIO_ACCOUNT_SID` and `TWILIO_AUTH_TOKEN`: Twilio account credentials.
- `TWILIO_SMS_FROM`: an SMS-capable Twilio number in E.164 format.
- `TWILIO_WHATSAPP_FROM`: a WhatsApp-enabled Twilio sender; use `whatsapp:+...`
  or the E.164 sender number.
- `TWILIO_ALLOWED_RECIPIENTS`: comma-separated E.164 destination numbers
  approved for this deployment. The same list limits inbound senders. Leave
  empty to block outbound messages and ignore inbound senders.
- `TWILIO_CONSENTED_RECIPIENTS`: comma-separated E.164 numbers with documented,
  current recipient opt-in. A number must appear in both this list and the
  allowlist before SAHAJ can send to it. Keep this list updated when consent is
  withdrawn; the review UI also requires the sender to confirm consent.
- `MESSAGE_OPTOUT_FILE`: private local JSON file recording inbound STOP and
  unsubscribe requests (default `.data/message-opt-outs.json`). Opt-outs take
  precedence over the consent allowlist and outbound requests are rejected.
  Keep this file private and backed up; use durable shared storage for
  multi-instance deployments. A user is not re-subscribed by sending START:
  re-subscription requires recording fresh consent, updating the consent list,
  and having an administrator remove the number from this suppression file.
- `TWILIO_PUBLIC_BASE_URL`: the public HTTPS origin of the server, without a
  path (for example `https://sahaj.example.com`). Required to enable sending,
  signed webhooks, and delivery status callbacks.

The credentials stay in `.env` and are never sent to the browser. The browser
posts a reviewed message to `POST /api/messages/send`; the backend requires a
valid E.164 recipient, exact allowlisting, a valid channel, an idempotency key,
and per-IP plus global rate limits. The default limits are 5 messages per IP
per hour and 20 total per server process per hour. Use a single-instance
deployment or shared rate-limit storage when scaling horizontally.

In Twilio, configure the inbound message webhook as
`https://<your-host>/api/messages/webhooks/twilio/incoming`. The server verifies
Twilio's `X-Twilio-Signature` against the configured canonical public URL.
Set the webhook method to `POST` and the content type to
`application/x-www-form-urlencoded`. Configure the status callback URL as
`https://<your-host>/api/messages/webhooks/twilio/status` if setting it
manually; the backend also attaches this callback to outbound messages.
Outbound status callbacks are set automatically when `TWILIO_PUBLIC_BASE_URL`
is configured. Webhooks require public HTTPS; local HTTP development cannot
verify production Twilio callbacks. See [Twilio webhook security](https://www.twilio.com/docs/usage/webhooks/webhooks-security)
and [outbound status callbacks](https://www.twilio.com/docs/messaging/guides/track-outbound-message-status).

Delivery status, inbound idempotency, and messaging reminder data are kept in
bounded in-memory server storage and are therefore lost on server restart.
Opt-out state is persisted separately in `MESSAGE_OPTOUT_FILE`.
Inbound messages use the existing AI intent provider when configured, with the
existing rule parser as a fallback. Reminder actions from SMS/WhatsApp operate
only on message-channel reminders associated with that allowlisted sender;
they never access or modify reminders in the browser's LocalStorage. The
message-channel reminder records expire after 30 days of inactivity, while
short-term follow-up and create-clarification context expires after 10 minutes.
The AI receives the current message and minimal context flags, never reminder
records or phone numbers. Ambiguous targets are clarified, deletions require a
separate yes/no confirmation, and successful replies are sent only after the
existing store helper verifies the operation. Without AI configuration, the
rule-based parser continues to handle supported commands; unsupported text
receives a localized fallback. Keep the approved inbound sender allowlist
limited to users who have consented to messaging.

The app has no built-in user accounts or application authentication.
Recipient allowlisting, explicit UI confirmation, server-side opt-in checks,
strict rate limits, and Twilio signature verification constrain provider
delivery and protect callbacks but do not authenticate browser API callers.
**Public exposure remains prohibited until proper production authentication
and infrastructure controls are configured and verified.** Never put Twilio
credentials or an API-wide secret in frontend code or expose `.env`.

### Messaging verification

Run the automated suite, which uses mocked provider clients and signed test
webhooks; it does not send real SMS/WhatsApp messages:

```bash
npm test
```

For a real account smoke test, configure the Twilio credentials, sender,
consented/allowlisted test destination, public HTTPS URL, and both Twilio
webhooks above. Start with `npm start`, verify `GET /api/health`, then send a
message from a consenting allowlisted number. Test a reviewed outbound send,
reply with `STOP`, confirm further outbound sends are refused, send a supported
reminder command, verify status callbacks in the UI/server, and test that a
duplicate webhook does not repeat the operation. Check the Twilio console for
provider delivery status. Real testing is blocked until valid account
credentials, an approved sender/destination, and a public HTTPS callback URL
are available.

The browser sends an idempotency key and the backend suppresses duplicate sends
for repeated requests while the process is running. Provider HTTP 429 responses
are the only automatic-safe retry case; retry with the same message and key.
Network timeouts and other ambiguous provider failures are cached as
`message_outcome_unknown`, keep the draft locked against resend, and require
checking the Twilio console before taking further action. Do not edit an
ambiguous draft into a new send. Idempotency state is currently in memory, so
restarting the server or using multiple server instances loses/shards the
deduplication state. Use durable shared idempotency storage before production
multi-instance deployment; never blindly retry a request after a server restart.

Additional messaging settings:

- `TWILIO_REQUEST_TIMEOUT_MS`: provider request timeout (default: `10000`).
- `MESSAGE_RATE_LIMIT_WINDOW_MS`: send-rate window in milliseconds (default:
  `3600000`).
- `MESSAGE_SEND_RATE_LIMIT_MAX`: per-IP sends per window (default: `5`).
- `MESSAGE_SEND_GLOBAL_RATE_LIMIT_MAX`: total sends per server process/window
  (default: `20`).

## Phase 5: Reminder History

Reminder records and their history are stored in browser `localStorage` using
the existing store. The structured `sahaj_reminder_history` key preserves event
timestamps and snapshots of each reminder's title, scheduled date/time, and
category. History is local to this browser profile and device; it is not sent to
the AI provider or the messaging backend.

The history timeline records create, edit, completion, reopening, deletion,
undo/restore, and overdue events. Existing reminders are locally backfilled
with their available creation and completion timestamps when history is first
opened. Overdue events are reconciled while the app is open and when history is
opened; the browser cannot record events while the app and browser are closed.

The history dashboard calculates total created from unique reminder creation
events plus current records, and completed/pending/overdue counts from current
stored reminder states. Activity bars count actual stored history events for
each of the last seven local calendar days. Filters affect recent activity and
the chart; counts summarize all current records and do not change with filters.
Only the ten most recent matching events are rendered at once so large histories
do not create an unbounded page.

Each reminder can use one of the local categories Health, Appointments,
Home & household, Personal, or Other. New reminders can choose a category
explicitly or select automatic classification, which uses only local title
keywords. History can be searched and filtered by event date, event type, and
category, and sorted newest-first or oldest-first. Clearing browser site data
or using a different browser profile removes this local history.

## User Preferences

Open Settings with the gear button in the header. Preferences can be changed and
saved together or reset to defaults. Language, response style, supported
text-to-speech voice/rate/pitch, displayed time/date formats, in-app reminder
alerts, and spoken reminder alerts are stored locally under
`sahaj_preferences`; existing `sahaj_language` data is kept in sync for
compatibility. No personal details are inferred. Voice choices are local to the
device/browser, and this feature does not request operating-system notification
permission: in-app alerts only run while SAHAJ is open.
AI preference-aware replies are separately opt-in through “Use my preferences
for AI replies”. When enabled, only the selected response style and date/time
formats are sent alongside the selected UI language and a few short-term
conversation flags. Voice selection, reminder records, task details, and
personal details are never sent as preference context. Disabling the option
removes style/format preferences from AI requests; the selected language
remains necessary for the existing multilingual intent pipeline.

The Settings privacy section can clear in-memory conversation context (including
pending clarifications) or clear reminder history after confirmation. Clearing
history does not delete reminder records, and historical events are not recreated
from existing reminders after the clear. New activity can add new history events.
Conversation context is not saved across reloads and expires after 10 minutes.
Reminder history has no automatic age-based expiration; users can clear it from
Settings. Preferences can be reset to defaults after confirmation, which also
turns off AI preference personalization.

This is a local-first application: LocalStorage data is scoped to the current
browser profile and origin, is not encrypted by SAHAJ, and is not synchronized
between devices. There is no account identity or user-level isolation in the
browser app. Anyone with access to the same browser profile may be able to access
its stored reminders and history. Clearing browser site data removes those
records. The app does not persist conversation transcripts; its short-lived
in-memory context is separate from reminder history.

### Phase 5 audit status

The Phase 5 audit report is in
[PHASE5-COMPLETION-REPORT.md](./PHASE5-COMPLETION-REPORT.md). The latest complete
`npm test` run passed all 94 tests. These tests cover local history, dashboard
analytics, preferences, personalization request minimization, privacy controls,
and mocked Phase 1–4 integrations. Live AI and SMS/WhatsApp provider requests
were not verified because provider credentials are not configured; live
microphone behavior also depends on browser permissions and device support.

The six-phase end-to-end testing report is in
[PHASE1-6-TEST-REPORT.md](./PHASE1-6-TEST-REPORT.md). It records the current
test run, responsive browser checks, the narrow-screen fix, local production
startup check, and provider/device-dependent tests that remain blocked.

The latest code-quality and bug-fixing audit is in
[CODE-QUALITY-AUDIT.md](./CODE-QUALITY-AUDIT.md). Its `npm test` run passed all
97 tests, and it records syntax, dependency, browser diagnostic, and audit
results alongside the fixes for AI preference validation and message-status
timeouts.

The latest responsive layout and browser viewport checks are documented in
[RESPONSIVE-DESIGN-REPORT.md](./RESPONSIVE-DESIGN-REPORT.md).

The production security review is documented in
[PRODUCTION-SECURITY-AUDIT.md](./PRODUCTION-SECURITY-AUDIT.md). It found no
critical or high-severity vulnerabilities. The API authentication gap remains
an explicit production limitation; public exposure is prohibited until proper
authentication and infrastructure controls are configured.

The latest pre-deployment checks and blockers are in
[DEPLOYMENT-REPORT.md](./DEPLOYMENT-REPORT.md). Render is the selected target,
but deployment is paused: the private-access architecture and production
authentication/network controls are not yet verified. No production build
script exists, and no live deployment was performed.

## Running Tests
```bash
npm test
```

The speech integration tests use mocked browser recognition and synthesis APIs to verify transcript handling, AI classification, follow-up reminder updates, spoken confirmations, error handling, and duplicate-event protection. Live microphone behavior depends on browser support, microphone permissions, and a secure origin.
