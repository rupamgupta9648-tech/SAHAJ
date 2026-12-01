import { t } from '../i18n.js';
import { icons } from '../icons.js';
import { escapeHTML, formatFriendlyDate, formatTime } from '../utils.js';
import { renderMicButton } from '../components/micButton.js';
import { isSpeechRecognitionSupported } from '../speech.js';

/**
 * Voice Assistant Screen.
 * Supports live Web Speech API transcription + honest fallback input & sample phrases.
 */
export function renderVoiceScreen({
  lang,
  preferences = { dateFormat: 'locale', timeFormat: '12h' },
  micState, // 'idle' | 'listening' | 'processing' | 'success' | 'error'
  transcript,
  statusText,
  errorNotice,
  assistantReply,
  createdReminder,
  reminderDraft = null,
  showFallback,
  onBack,
  onMicTap,
  onStopListening,
  onCancel,
  onRetry,
  onSubmitText,
  onToggleFallback,
  onOpenReminders,
  onOpenReadAloud
}) {
  const speechSupported = isSpeechRecognitionSupported();
  const isClarifying = Boolean(reminderDraft);
  const samplePhrases = (isClarifying ? t(lang, 'clarifySamplePhrases') : t(lang, 'samplePhrases')) || [];

  let headingText = t(lang, 'listeningHeading');
  if (micState === 'idle') headingText = isClarifying ? t(lang, 'clarifyReminderHeading') : t(lang, 'micTapAndSpeak');
  else if (micState === 'processing') headingText = t(lang, 'processingStatus');
  else if (micState === 'success') headingText = t(lang, 'successStatus');
  else if (micState === 'error') headingText = t(lang, 'errorStatus');

  const micAriaLabel =
    micState === 'listening'
      ? t(lang, 'stopListening')
      : micState === 'idle'
        ? t(lang, 'micAriaIdle')
        : t(lang, 'retry');

  const chipsTitle = isClarifying ? t(lang, 'clarifyHintChipsTitle') : t(lang, 'samplesTitle');
  const inputInitialValue = isClarifying ? '' : (transcript || '');

  const draftSummaryParts = [];
  if (reminderDraft?.title) draftSummaryParts.push(`${t(lang, 'labelReminderTask')}: ${reminderDraft.title}`);
  if (reminderDraft?.date) draftSummaryParts.push(`${t(lang, 'labelReminderDate')}: ${formatFriendlyDate(reminderDraft.date, lang, preferences.dateFormat)}`);
  if (reminderDraft?.time) draftSummaryParts.push(`${t(lang, 'labelReminderTime')}: ${formatTime(reminderDraft.time, preferences.timeFormat)}`);

  const chipsHtml = samplePhrases
    .map(
      (phrase, idx) => `
      <button type="button" class="sample-chip" data-sample-idx="${idx}">
        "${escapeHTML(phrase)}"
      </button>
    `
    )
    .join('');

  return {
    html: `
      <section class="screen-container voice-screen" aria-labelledby="voice-heading">
        <div class="screen-top-bar">
          <button type="button" id="voice-back-btn" class="btn-back">
            ${icons.arrowLeft}
            <span>${escapeHTML(t(lang, 'back'))}</span>
          </button>
        </div>

        <header class="voice-header">
          <h1 id="voice-heading" class="heading-display">${escapeHTML(headingText)}</h1>
          <p class="text-body text-support">${escapeHTML(t(lang, 'listeningSupport'))}</p>
        </header>

        <div class="voice-centre">
          ${renderMicButton({
            id: 'voice-mic-btn',
            state: micState,
            ariaLabel: micAriaLabel
          })}
          <p class="voice-status-label" aria-live="polite">${escapeHTML(statusText)}</p>
        </div>

        <div class="transcript-box" aria-live="polite">
          ${
            transcript
              ? `<p class="transcript-text">“${escapeHTML(transcript)}”</p>`
              : `<p class="transcript-placeholder">${escapeHTML(t(lang, 'transcriptPlaceholder'))}</p>`
          }
        </div>

        ${errorNotice ? `
          <div class="notice-box error" role="alert">
            ${icons.alertCircle}
            <span>${escapeHTML(errorNotice)}</span>
          </div>
        ` : ''}

        ${assistantReply ? `
          <div class="notice-box ${createdReminder ? 'success' : 'info'}" role="status">
            ${createdReminder ? icons.checkCircle : icons.volume}
            <div style="display:flex;flex-direction:column;gap:10px;width:100%;">
              <span class="text-important">${escapeHTML(assistantReply)}</span>
              ${draftSummaryParts.length ? `
                <div class="text-support" style="font-weight:600;">
                  ${escapeHTML(draftSummaryParts.join(' · '))}
                </div>
              ` : ''}
              ${createdReminder ? `
                <div>
                  <button type="button" id="voice-view-reminders-btn" class="btn btn-soft btn-sm">
                    ${icons.bell}
                    <span>${escapeHTML(t(lang, 'voiceReminderActionView'))}</span>
                  </button>
                </div>
              ` : ''}
            </div>
          </div>
        ` : ''}

        <div class="voice-controls">
          ${micState === 'listening' ? `
            <button type="button" id="voice-stop-btn" class="btn btn-primary">
              ${icons.stop}
              <span>${escapeHTML(t(lang, 'stopListening'))}</span>
            </button>
          ` : `
            <button type="button" id="voice-retry-btn" class="btn btn-primary">
              ${micState === 'idle' ? icons.mic : icons.refresh}
              <span>${escapeHTML(micState === 'idle' ? t(lang, 'micTapAndSpeak') : t(lang, 'retry'))}</span>
            </button>
          `}
          <button type="button" id="voice-cancel-btn" class="btn btn-secondary">
            ${icons.x}
            <span>${escapeHTML(t(lang, 'cancel'))}</span>
          </button>
        </div>

        <div class="surface-card voice-fallback-card">
          ${!speechSupported ? `
            <div class="notice-box info">
              ${icons.info}
              <span>${escapeHTML(t(lang, 'speechUnsupportedNotice'))}</span>
            </div>
          ` : `
            <button type="button" id="toggle-fallback-btn" class="btn btn-ghost btn-sm" aria-expanded="${showFallback ? 'true' : 'false'}">
              ${escapeHTML(t(lang, 'typeInsteadToggle'))}
            </button>
          `}

          ${(!speechSupported || showFallback) ? `
            <form id="voice-text-form" class="form-field" style="gap:12px;">
              <label for="voice-text-input" class="form-label">${escapeHTML(t(lang, 'typeCommandLabel'))}</label>
              <input
                id="voice-text-input"
                type="text"
                class="form-input"
                placeholder="${escapeHTML(t(lang, 'typeCommandPlaceholder'))}"
                value="${escapeHTML(inputInitialValue)}"
              />
              <div style="display:flex;flex-wrap:wrap;gap:10px;">
                <button type="submit" class="btn btn-primary btn-sm" style="flex:1 1 160px;">
                  ${escapeHTML(t(lang, 'runCommandBtn'))}
                </button>
                <button type="button" id="quick-read-aloud-btn" class="btn btn-soft btn-sm">
                  ${icons.volume}
                  <span>${escapeHTML(t(lang, 'openReadAloudQuick'))}</span>
                </button>
              </div>
            </form>

            <div>
              <p class="text-support" style="margin-bottom:10px;font-weight:600;">${escapeHTML(chipsTitle)}</p>
              <div class="sample-phrases-list">
                ${chipsHtml}
              </div>
            </div>
          ` : ''}
        </div>
      </section>
    `,
    mount(container) {
      container.querySelector('#voice-back-btn')?.addEventListener('click', onBack);
      container.querySelector('#voice-mic-btn')?.addEventListener('click', onMicTap);
      container.querySelector('#voice-stop-btn')?.addEventListener('click', onStopListening);
      container.querySelector('#voice-retry-btn')?.addEventListener('click', onRetry);
      container.querySelector('#voice-cancel-btn')?.addEventListener('click', onCancel);
      container.querySelector('#toggle-fallback-btn')?.addEventListener('click', onToggleFallback);
      container.querySelector('#voice-view-reminders-btn')?.addEventListener('click', onOpenReminders);
      container.querySelector('#quick-read-aloud-btn')?.addEventListener('click', onOpenReadAloud);

      container.querySelector('#voice-text-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const input = container.querySelector('#voice-text-input');
        const val = input?.value?.trim() || '';
        if (val) onSubmitText(val);
      });

      container.querySelectorAll('.sample-chip').forEach((chip) => {
        chip.addEventListener('click', () => {
          const idx = Number(chip.getAttribute('data-sample-idx'));
          const phrase = samplePhrases[idx];
          if (phrase) onSubmitText(phrase);
        });
      });
    }
  };
}
