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
- **Safe Message Review & Confirmation:** Prepares spoken messages for explicit review (*Yes, Send Message*, *Edit Message*, *Cancel*) and never sends automatically. External SMS/WhatsApp delivery is clearly marked as simulated for demo purposes.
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

## Running Tests
```bash
npm test
```

The speech integration tests use mocked browser recognition and synthesis APIs to verify transcript handling, AI classification, follow-up reminder updates, spoken confirmations, error handling, and duplicate-event protection. Live microphone behavior depends on browser support, microphone permissions, and a secure origin.
