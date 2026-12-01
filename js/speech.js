/**
 * Web Speech API wrapper for Speech Recognition and Text-to-Speech (TTS).
 * Detects browser support honestly and maps errors cleanly.
 */

export function isSpeechRecognitionSupported() {
  return typeof window !== 'undefined' &&
    Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
}

export function getSpeechRecognitionErrorType(errorCode) {
  if (['not-allowed', 'service-not-allowed'].includes(errorCode)) return 'permission';
  if (errorCode === 'audio-capture') return 'microphone';
  if (errorCode === 'network') return 'network';
  if (errorCode === 'no-speech') return 'no-speech';
  if (['unsupported', 'language-not-supported'].includes(errorCode)) return 'unsupported';
  return 'unknown';
}

export function isTTSSupported() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function getSpeechLangCode(lang) {
  if (lang === 'hi' || lang === 'hinglish') return 'hi-IN';
  return 'en-IN';
}

export function splitTextIntoChunks(text, maxChunkLength = 180) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  if (clean.length <= maxChunkLength) return [clean];

  // Split at sentence boundaries (English + Devanagari danda) while keeping punctuation.
  const sentences = clean
    .split(/(?<=[.!?।])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const chunks = [];
  let buffer = '';

  const pushWordSplit = (longSegment) => {
    const words = longSegment.split(/\s+/);
    let line = '';
    for (const word of words) {
      if (!word) continue;
      if (word.length > maxChunkLength) {
        if (line) {
          chunks.push(line);
          line = '';
        }
        for (let i = 0; i < word.length; i += maxChunkLength) {
          chunks.push(word.slice(i, i + maxChunkLength));
        }
        continue;
      }
      const next = line ? `${line} ${word}` : word;
      if (next.length <= maxChunkLength) {
        line = next;
      } else {
        if (line) chunks.push(line);
        line = word;
      }
    }
    if (line) chunks.push(line);
  };

  for (const sentence of sentences) {
    if (sentence.length > maxChunkLength) {
      if (buffer) {
        chunks.push(buffer);
        buffer = '';
      }
      pushWordSplit(sentence);
      continue;
    }

    const combined = buffer ? `${buffer} ${sentence}` : sentence;
    if (combined.length <= maxChunkLength) {
      buffer = combined;
    } else {
      if (buffer) chunks.push(buffer);
      buffer = sentence;
    }
  }

  if (buffer) chunks.push(buffer);
  return chunks;
}

export class VoiceRecognizer {
  constructor() {
    this.recognition = null;
    this.active = false;
    this.sessionId = 0;
    this.currentSession = null;
  }

  start({ lang = 'en', onInterim, onFinal, onError, onEnd }) {
    this.abort();
    const SpeechRec = typeof window !== 'undefined'
      ? window.SpeechRecognition || window.webkitSpeechRecognition
      : null;
    if (!SpeechRec) {
      onError?.('unsupported');
      return false;
    }

    let rec;
    try {
      rec = new SpeechRec();
      rec.lang = getSpeechLangCode(lang);
      rec.interimResults = true;
      rec.continuous = false;
      rec.maxAlternatives = 1;
    } catch {
      onError?.('start-failed');
      return false;
    }

    this.sessionId += 1;
    const session = {
      id: this.sessionId,
      rec,
      finalTranscript: '',
      latestTranscript: '',
      settled: false,
      aborted: false
    };
    this.currentSession = session;

    const isCurrent = () => this.currentSession === session && !session.aborted;

    rec.onresult = (event) => {
      if (!isCurrent()) return;
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const piece = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          session.finalTranscript += piece;
        } else {
          interim += piece;
        }
      }
      const combined = `${session.finalTranscript} ${interim}`.trim();
      if (combined) {
        session.latestTranscript = combined;
        onInterim?.(combined);
      }
    };

    rec.onerror = (event) => {
      if (!isCurrent() || session.settled) return;
      session.settled = true;
      this.active = false;
      this.currentSession = null;
      if (event.error === 'aborted') return;
      onError?.(event.error || 'unknown');
    };

    rec.onend = () => {
      if (this.currentSession === session) {
        this.active = false;
        this.currentSession = null;
      }
      if (session.aborted) return;
      if (!session.settled) {
        session.settled = true;
        const resolved = (session.finalTranscript.trim() || session.latestTranscript || '').trim();
        onFinal?.(resolved);
      }
      onEnd?.();
    };

    try {
      this.recognition = rec;
      this.active = true;
      rec.start();
      return true;
    } catch {
      this.active = false;
      this.currentSession = null;
      session.settled = true;
      onError?.('start-failed');
      return false;
    }
  }

  stop() {
    const session = this.currentSession;
    if (session && this.active) {
      try {
        session.rec.stop();
      } catch {
        // Ignore stop errors
      }
    }
    this.active = false;
  }

  abort() {
    const session = this.currentSession;
    if (session) {
      session.aborted = true;
      session.settled = true;
      try {
        session.rec.abort();
      } catch {
        // Ignore abort errors
      }
    }
    this.currentSession = null;
    this.recognition = null;
    this.active = false;
  }
}

export class SpeechPlayer {
  constructor() {
    this.currentUtterance = null;
    this.state = 'idle'; // 'idle' | 'speaking' | 'paused'
    this.onStateChange = null;
    this.onErrorChange = null;
    this.playbackId = 0;
  }

  getVoices() {
    if (!isTTSSupported()) return [];
    return window.speechSynthesis.getVoices() || [];
  }

  pickBestVoice(lang, preferredVoiceURI = '') {
    const voices = this.getVoices();
    if (!voices.length) return null;

    if (preferredVoiceURI) {
      const exact = voices.find((v) => v.voiceURI === preferredVoiceURI);
      if (exact) return exact;
    }

    const targetPrefixes =
      lang === 'hi'
        ? ['hi-IN', 'hi']
        : lang === 'hinglish'
          ? ['hi-IN', 'en-IN', 'hi', 'en']
          : ['en-IN', 'en-GB', 'en-US', 'en'];

    for (const prefix of targetPrefixes) {
      const found = voices.find((v) => v.lang && v.lang.toLowerCase().startsWith(prefix.toLowerCase()));
      if (found) return found;
    }
    return voices[0];
  }

  speak(text, { lang = 'en', rate = 0.95, pitch = 1, voiceURI = '', onState, onError } = {}) {
    if (!isTTSSupported() || typeof SpeechSynthesisUtterance === 'undefined') {
      onError?.('unsupported');
      return false;
    }

    const chunks = splitTextIntoChunks(text);
    if (!chunks.length) return false;

    this.stop();
    this.playbackId += 1;
    const myPlaybackId = this.playbackId;
    this.onStateChange = onState || null;
    this.onErrorChange = onError || null;

    const voice = this.pickBestVoice(lang, voiceURI);
    const resolvedLang = voice ? voice.lang : getSpeechLangCode(lang);

    const speakChunk = (index) => {
      if (myPlaybackId !== this.playbackId) return;

      if (index >= chunks.length) {
        this.state = 'idle';
        this.currentUtterance = null;
        this.onStateChange?.('idle');
        return;
      }

      const utterance = new SpeechSynthesisUtterance(chunks[index]);
      if (voice) utterance.voice = voice;
      utterance.lang = resolvedLang;
      utterance.rate = rate;
      utterance.pitch = pitch;

      utterance.onstart = () => {
        if (myPlaybackId !== this.playbackId) return;
        this.state = 'speaking';
        this.onStateChange?.('speaking');
      };

      utterance.onpause = () => {
        if (myPlaybackId !== this.playbackId) return;
        this.state = 'paused';
        this.onStateChange?.('paused');
      };

      utterance.onresume = () => {
        if (myPlaybackId !== this.playbackId) return;
        this.state = 'speaking';
        this.onStateChange?.('speaking');
      };

      utterance.onend = () => {
        if (myPlaybackId !== this.playbackId) return;
        // Stop cleanly if the player was canceled/idled before this event arrived.
        if (this.state === 'idle') return;
        speakChunk(index + 1);
      };

      utterance.onerror = (event) => {
        if (myPlaybackId !== this.playbackId) return;
        const errCode = event?.error || 'synthesis-failed';
        this.state = 'idle';
        this.currentUtterance = null;
        this.onStateChange?.('idle');
        if (errCode !== 'canceled' && errCode !== 'interrupted') {
          this.onErrorChange?.(errCode);
        }
      };

      this.currentUtterance = utterance;
      try {
        window.speechSynthesis.speak(utterance);
      } catch {
        this.state = 'idle';
        this.currentUtterance = null;
        this.onStateChange?.('idle');
        this.onErrorChange?.('synthesis-failed');
      }
    };

    this.state = 'speaking';
    this.onStateChange?.('speaking');
    speakChunk(0);
    return true;
  }

  pause() {
    if (isTTSSupported() && this.state === 'speaking') {
      try {
        window.speechSynthesis.pause();
      } catch {
        // Ignore browser pause errors
      }
      this.state = 'paused';
      this.onStateChange?.('paused');
    }
  }

  resume() {
    if (isTTSSupported() && this.state === 'paused') {
      try {
        window.speechSynthesis.resume();
      } catch {
        // Ignore browser resume errors
      }
      this.state = 'speaking';
      this.onStateChange?.('speaking');
    }
  }

  stop() {
    this.playbackId += 1;
    if (isTTSSupported()) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore cancel errors
      }
    }
    this.state = 'idle';
    this.currentUtterance = null;
    this.onStateChange?.('idle');
  }
}

export const speechPlayer = new SpeechPlayer();
export const voiceRecognizer = new VoiceRecognizer();
