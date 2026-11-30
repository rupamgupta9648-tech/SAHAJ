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
- **Reminders Management:** Create reminders by voice or accessible form, edit, mark complete/upcoming, and delete with undo. Starts empty with no fake pre-populated data.
- **Read Text Aloud (TTS):** Uses browser `speechSynthesis` with Play, Pause, Resume, Stop, speaking indicator, device voice selection, and slow/normal reading speed.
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
Outbound status callbacks are set automatically when `TWILIO_PUBLIC_BASE_URL`
is configured. Webhooks require public HTTPS; local HTTP development cannot
verify production Twilio callbacks. See [Twilio webhook security](https://www.twilio.com/docs/usage/webhooks/webhooks-security)
and [outbound status callbacks](https://www.twilio.com/docs/messaging/guides/track-outbound-message-status).

Delivery status is kept in bounded in-memory server storage and is therefore
lost on server restart. Inbound messages are classified through the existing
AI provider when configured; reminder records remain local to the browser, so
an inbound text cannot view or change a reminder. Without AI configuration,
the webhook returns a short localized fallback. The inbound webhook responds
to the allowed sender using Twilio's incoming-message response.

The current app has no user authentication system. Recipient allowlisting,
explicit UI confirmation, server-side opt-in allowlisting, strict rate limits,
and Twilio signature verification reduce exposure, but they are not a
substitute for user authentication. Do not expose this deployment to untrusted
users or the public internet until an application authentication/authorization
layer is added. Never put Twilio credentials in frontend code or expose `.env`.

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

## Running Tests
```bash
npm test
```

The speech integration tests use mocked browser recognition and synthesis APIs to verify transcript handling, AI classification, follow-up reminder updates, spoken confirmations, error handling, and duplicate-event protection. Live microphone behavior depends on browser support, microphone permissions, and a secure origin.
