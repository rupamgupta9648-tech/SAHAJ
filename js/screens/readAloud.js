import { t } from '../i18n.js';
import { icons } from '../icons.js';
import { escapeHTML } from '../utils.js';
import { isTTSSupported } from '../speech.js';

export function renderReadAloudScreen({
  lang,
  text,
  ttsState, // 'idle' | 'speaking' | 'paused'
  errorNotice = '',
  voices,
  selectedVoiceURI,
  rate,
  onBack,
  onTextChange,
  onClearText,
  onLoadSample,
  onVoiceChange,
  onRateChange,
  onPlay,
  onPause,
  onResume,
  onStop
}) {
  const ttsSupported = isTTSSupported();
  const trimmedLen = (text || '').length;

  const voiceOptionsHtml = voices.length
    ? voices
        .map(
          (v) => `
          <option value="${escapeHTML(v.voiceURI)}" ${v.voiceURI === selectedVoiceURI ? 'selected' : ''}>
            ${escapeHTML(v.name)} (${escapeHTML(v.lang)})
          </option>
        `
        )
        .join('')
    : `<option value="">Default Device Voice</option>`;

  return {
    html: `
      <section class="screen-container read-aloud-screen" aria-labelledby="read-aloud-heading">
        <div class="screen-top-bar">
          <button type="button" id="read-back-btn" class="btn-back">
            ${icons.arrowLeft}
            <span>${escapeHTML(t(lang, 'back'))}</span>
          </button>
          <button type="button" id="load-sample-text-btn" class="btn btn-soft btn-sm">
            <span>${escapeHTML(t(lang, 'sampleReadTextBtn'))}</span>
          </button>
        </div>

        <header class="screen-header-block">
          <h1 id="read-aloud-heading" class="heading-display">${escapeHTML(t(lang, 'readAloudHeading'))}</h1>
          <p class="text-body text-support">${escapeHTML(t(lang, 'readAloudSupport'))}</p>
        </header>

        ${!ttsSupported ? `
          <div class="notice-box error" role="alert">
            ${icons.alertCircle}
            <span>${escapeHTML(t(lang, 'ttsUnsupportedNotice'))}</span>
          </div>
        ` : ''}

        ${errorNotice ? `
          <div class="notice-box error" role="alert">
            ${icons.alertCircle}
            <span>${escapeHTML(errorNotice)}</span>
          </div>
        ` : ''}

        ${ttsState === 'speaking' ? `
          <div class="speaking-indicator" role="status" aria-live="polite">
            <div class="sound-bars" aria-hidden="true"><span></span><span></span><span></span></div>
            <span>${escapeHTML(t(lang, 'speakingIndicator'))}</span>
          </div>
        ` : ttsState === 'paused' ? `
          <div class="speaking-indicator" role="status" aria-live="polite">
            ${icons.pause}
            <span>${escapeHTML(t(lang, 'pausedIndicator'))}</span>
          </div>
        ` : ''}

        <div class="surface-card" style="display:flex;flex-direction:column;gap:16px;">
          <div class="form-field">
            <label for="read-aloud-textarea" class="sr-only">${escapeHTML(t(lang, 'readAloudHeading'))}</label>
            <textarea
              id="read-aloud-textarea"
              class="form-textarea"
              style="min-height:190px;font-size:1.25rem;"
              placeholder="${escapeHTML(t(lang, 'readAloudPlaceholder'))}"
            >${escapeHTML(text || '')}</textarea>
          </div>

          <div class="textarea-meta-row">
            <span id="read-char-count" class="text-support">
              ${trimmedLen} ${escapeHTML(t(lang, 'charactersLabel'))}
            </span>
            <button type="button" id="clear-read-text-btn" class="btn btn-ghost btn-sm" ${trimmedLen === 0 ? 'disabled' : ''}>
              ${icons.trash}
              <span>${escapeHTML(t(lang, 'clearText'))}</span>
            </button>
          </div>

          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;">
            <div class="form-field">
              <label for="tts-voice-select" class="form-label">${escapeHTML(t(lang, 'voiceSelectLabel'))}</label>
              <select id="tts-voice-select" class="form-select" ${!ttsSupported ? 'disabled' : ''}>
                ${voiceOptionsHtml}
              </select>
            </div>

            <div class="form-field">
              <label for="tts-rate-select" class="form-label">${escapeHTML(t(lang, 'speedSelectLabel'))}</label>
              <select id="tts-rate-select" class="form-select" ${!ttsSupported ? 'disabled' : ''}>
                <option value="0.82" ${Number(rate) < 0.9 ? 'selected' : ''}>${escapeHTML(t(lang, 'speedSlow'))}</option>
                <option value="0.98" ${Number(rate) >= 0.9 && Number(rate) < 1.1 ? 'selected' : ''}>${escapeHTML(t(lang, 'speedNormal'))}</option>
                <option value="1.15" ${Number(rate) >= 1.1 ? 'selected' : ''}>${escapeHTML(t(lang, 'preferencesSpeechFast'))}</option>
              </select>
            </div>
          </div>

          <div class="audio-controls-grid" role="group" aria-label="Audio playback controls">
            <button type="button" id="tts-play-btn" class="btn btn-primary btn-sm" ${!ttsSupported || !trimmedLen || ttsState === 'speaking' ? 'disabled' : ''}>
              ${icons.play}
              <span>${escapeHTML(t(lang, 'playBtn'))}</span>
            </button>
            <button type="button" id="tts-pause-btn" class="btn btn-secondary btn-sm" ${!ttsSupported || ttsState !== 'speaking' ? 'disabled' : ''}>
              ${icons.pause}
              <span>${escapeHTML(t(lang, 'pauseBtn'))}</span>
            </button>
            <button type="button" id="tts-resume-btn" class="btn btn-secondary btn-sm" ${!ttsSupported || ttsState !== 'paused' ? 'disabled' : ''}>
              ${icons.play}
              <span>${escapeHTML(t(lang, 'resumeBtn'))}</span>
            </button>
            <button type="button" id="tts-stop-btn" class="btn btn-danger-outline btn-sm" ${!ttsSupported || ttsState === 'idle' ? 'disabled' : ''}>
              ${icons.stop}
              <span>${escapeHTML(t(lang, 'stopBtn'))}</span>
            </button>
          </div>
        </div>
      </section>
    `,
    mount(container) {
      container.querySelector('#read-back-btn')?.addEventListener('click', onBack);
      container.querySelector('#load-sample-text-btn')?.addEventListener('click', onLoadSample);

      const textarea = container.querySelector('#read-aloud-textarea');
      const countEl = container.querySelector('#read-char-count');
      const clearBtn = container.querySelector('#clear-read-text-btn');
      const playBtn = container.querySelector('#tts-play-btn');

      textarea?.addEventListener('input', (e) => {
        const val = e.target.value;
        onTextChange(val);
        if (countEl) countEl.textContent = `${val.length} ${t(lang, 'charactersLabel')}`;
        if (clearBtn) clearBtn.disabled = val.length === 0;
        if (playBtn) playBtn.disabled = !ttsSupported || val.trim().length === 0 || ttsState === 'speaking';
      });

      container.querySelector('#clear-read-text-btn')?.addEventListener('click', onClearText);
      container.querySelector('#tts-voice-select')?.addEventListener('change', (e) => onVoiceChange(e.target.value));
      container.querySelector('#tts-rate-select')?.addEventListener('change', (e) => onRateChange(Number(e.target.value)));
      container.querySelector('#tts-play-btn')?.addEventListener('click', onPlay);
      container.querySelector('#tts-pause-btn')?.addEventListener('click', onPause);
      container.querySelector('#tts-resume-btn')?.addEventListener('click', onResume);
      container.querySelector('#tts-stop-btn')?.addEventListener('click', onStop);
    }
  };
}
