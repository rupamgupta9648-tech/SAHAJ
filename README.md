# SAHAJ — Voice-First Multilingual Accessibility Companion

**Tagline:** *Your Voice. Your Language. Your Independence.*

SAHAJ is a calm, voice-first accessibility web application designed for elderly users and individuals with visual or motor disabilities. It supports **Hindi (हिन्दी)**, **English**, and **Hinglish**.

## Implemented Features
- **Welcome & Language Selection Onboarding:** Spacious introduction and persistent Hindi, English, and Hinglish selection (`localStorage`).
- **Minimalist Voice-First Home Screen:** Strictly distraction-free layout centered on the SAHAJ microphone button, language selector, greeting, and 3-item bottom navigation (*Home*, *Reminders*, *Help*).
- **Voice Assistant & Multilingual Intent Parsing:** Uses the browser Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition`) when available, with honest capability detection and an accessible text/sample-phrase fallback.
- **Safe Message Review & Confirmation:** Prepares spoken messages for explicit review (*Yes, Send Message*, *Edit Message*, *Cancel*) and never sends automatically. External SMS/WhatsApp delivery is clearly marked as simulated for demo purposes.
- **Reminders Management:** Create reminders by voice or accessible form, edit, mark complete/upcoming, and delete with undo. Starts empty with no fake pre-populated data.
- **Read Text Aloud (TTS):** Uses browser `speechSynthesis` with Play, Pause, Resume, Stop, speaking indicator, device voice selection, and slow/normal reading speed.
- **Accessible Help & Guidance:** Five step-by-step guides with spoken playback (*Hear Instructions Aloud*).

## Running Locally
Because SAHAJ uses ES modules (`<script type="module">`), serve it over a local HTTP server:

```bash
python3 -m http.server 8080
```

Then open `http://localhost:8080` in Chrome, Edge, or Safari.

## Running Tests
```bash
node --test tests/intentParser.test.mjs
```
