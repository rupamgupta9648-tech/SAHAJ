import { t } from '../i18n.js';
import { escapeHTML } from '../utils.js';
import { renderMicButton } from '../components/micButton.js';

/**
 * Minimalist Home Screen — Highest Priority.
 * Contains ONLY:
 * - (Header: SAHAJ logo + Language selector)
 * - "Namaste!"
 * - "How can I help you today?"
 * - One large central microphone
 * - "Tap and speak."
 * - "Hindi, English or Hinglish."
 * - (Bottom nav: Home, Reminders, Help)
 */
export function renderHomeScreen({ lang, onStartVoice }) {
  return {
    html: `
      <section class="home-screen" aria-labelledby="home-greeting-heading">
        <div class="home-greeting">
          <h1 id="home-greeting-heading" class="home-greeting-hello">${escapeHTML(t(lang, 'greetingHello'))}</h1>
          <p class="home-greeting-prompt">${escapeHTML(t(lang, 'greetingPrompt'))}</p>
        </div>

        <div class="home-mic-wrap">
          ${renderMicButton({
            id: 'home-mic-btn',
            state: 'idle',
            ariaLabel: t(lang, 'micAriaIdle')
          })}
          <div>
            <p class="home-instruction-primary">${escapeHTML(t(lang, 'micTapAndSpeak'))}</p>
            <p class="home-instruction-secondary">${escapeHTML(t(lang, 'micLangHint'))}</p>
          </div>
        </div>
      </section>
    `,
    mount(container) {
      const micBtn = container.querySelector('#home-mic-btn');
      micBtn?.addEventListener('click', onStartVoice);
    }
  };
}
