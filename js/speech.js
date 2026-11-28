/**
 * Web Speech API wrapper for Speech Recognition and Text-to-Speech (TTS).
 * Detects browser support honestly and maps errors cleanly.
 */

export function isSpeechRecognitionSupported() {
  return typeof window !== 'undefined' &&
    Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
}

export function isTTSSupported() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function getSpeechLangCode(lang) {
  if (lang === 'hi' || lang === 'hinglish') return 'hi-IN';
  return 'en-IN';
}

export class VoiceRecognizer {
  constructor() {
    this.recognition = null;
    this.active = false;
  }

  start({ lang = 'en', onInterim, onFinal, onError, onEnd }) {
    this.stop();
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      onError?.('unsupported');
      return false;
    }

    const rec = new SpeechRec();
    rec.lang = getSpeechLangCode(lang);
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 1;

    let finalTranscript = '';
    let settled = false;

    rec.onresult = (event) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const piece = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          finalTranscript += piece;
        } else {
          interim += piece;
        }
      }
      if (interim || finalTranscript) {
        onInterim?.((finalTranscript + ' ' + interim).trim());
      }
    };

    rec.onerror = (event) => {
      settled = true;
      this.active = false;
      onError?.(event.error || 'unknown');
    };

    rec.onend = () => {
      this.active = false;
      if (!settled) {
        onFinal?.(finalTranscript.trim());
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
      onError?.('start-failed');
      return false;
    }
  }

  stop() {
    if (this.recognition && this.active) {
      try {
        this.recognition.stop();
      } catch {
        // Ignore stop errors
      }
    }
    this.active = false;
  }

  abort() {
    if (this.recognition && this.active) {
      try {
        this.recognition.abort();
      } catch {
        // Ignore abort errors
      }
    }
    this.active = false;
  }
}

export class SpeechPlayer {
  constructor() {
    this.currentUtterance = null;
    this.state = 'idle'; // 'idle' | 'speaking' | 'paused'
    this.onStateChange = null;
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

  speak(text, { lang = 'en', rate = 0.95, voiceURI = '', onState } = {}) {
    if (!isTTSSupported() || !text || !text.trim()) return false;

    this.stop();
    this.onStateChange = onState || null;

    const utterance = new SpeechSynthesisUtterance(text.trim());
    const voice = this.pickBestVoice(lang, voiceURI);
    if (voice) {
      utterance.voice = voice;
      utterance.lang = voice.lang;
    } else {
      utterance.lang = getSpeechLangCode(lang);
    }
    utterance.rate = rate;
    utterance.pitch = 1.0;

    utterance.onstart = () => {
      this.state = 'speaking';
      this.onStateChange?.('speaking');
    };

    utterance.onpause = () => {
      this.state = 'paused';
      this.onStateChange?.('paused');
    };

    utterance.onresume = () => {
      this.state = 'speaking';
      this.onStateChange?.('speaking');
    };

    utterance.onend = () => {
      this.state = 'idle';
      this.currentUtterance = null;
      this.onStateChange?.('idle');
    };

    utterance.onerror = () => {
      this.state = 'idle';
      this.currentUtterance = null;
      this.onStateChange?.('idle');
    };

    this.currentUtterance = utterance;
    this.state = 'speaking';
    this.onStateChange?.('speaking');
    window.speechSynthesis.speak(utterance);
    return true;
  }

  pause() {
    if (isTTSSupported() && this.state === 'speaking') {
      window.speechSynthesis.pause();
      this.state = 'paused';
      this.onStateChange?.('paused');
    }
  }

  resume() {
    if (isTTSSupported() && this.state === 'paused') {
      window.speechSynthesis.resume();
      this.state = 'speaking';
      this.onStateChange?.('speaking');
    }
  }

  stop() {
    if (isTTSSupported()) {
      window.speechSynthesis.cancel();
    }
    this.state = 'idle';
    this.currentUtterance = null;
    this.onStateChange?.('idle');
  }
}

export const speechPlayer = new SpeechPlayer();
export const voiceRecognizer = new VoiceRecognizer();
