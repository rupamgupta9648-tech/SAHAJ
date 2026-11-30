import { t } from '../i18n.js';
import { escapeHTML } from '../utils.js';

export function renderWelcomeScreen({ lang, onGetStarted }) {
  return {
    html: `
      <section class="welcome-screen" aria-labelledby="welcome-heading">
        <div class="welcome-brand">
          <img
            src="./assets/sahaj-logo.svg"
            alt="SAHAJ microphone and sound-wave logo"
            class="welcome-logo"
            width="84"
            height="84"
          />
          <div class="welcome-brand-name">${escapeHTML(t(lang, 'brandName'))}</div>
          <p class="welcome-tagline">${escapeHTML(t(lang, 'tagline'))}</p>
        </div>

        <div class="welcome-hero">
          <svg class="welcome-illustration" viewBox="0 0 220 150" fill="none" role="img" aria-label="Calm lavender voice waves representing accessible voice interaction">
            <rect x="22" y="20" width="176" height="110" rx="28" fill="#F0E9FF" stroke="#E9DFFF" stroke-width="2"/>
            <circle cx="110" cy="75" r="42" fill="#E9DFFF"/>
            <circle cx="110" cy="75" r="28" fill="#B69AE8"/>
            <rect x="104" y="59" width="12" height="22" rx="6" fill="#FFFFFF"/>
            <path d="M97 74.5C97 81.68 102.82 87.5 110 87.5C117.18 87.5 123 81.68 123 74.5" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round"/>
            <line x1="110" y1="87.5" x2="110" y2="94" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round"/>
            <path d="M56 60C48 69 48 81 56 90" stroke="#9675D3" stroke-width="4" stroke-linecap="round" opacity="0.65"/>
            <path d="M43 50C32 64 32 86 43 100" stroke="#B69AE8" stroke-width="3.5" stroke-linecap="round" opacity="0.45"/>
            <path d="M164 60C172 69 172 81 164 90" stroke="#9675D3" stroke-width="4" stroke-linecap="round" opacity="0.65"/>
            <path d="M177 50C188 64 188 86 177 100" stroke="#B69AE8" stroke-width="3.5" stroke-linecap="round" opacity="0.45"/>
          </svg>

          <h1 id="welcome-heading" class="heading-display">${escapeHTML(t(lang, 'welcomeHeading'))}</h1>
          <p class="text-body text-support">${escapeHTML(t(lang, 'welcomeSupport'))}</p>
        </div>

        <div class="welcome-actions">
          <button type="button" id="welcome-start-btn" class="btn btn-primary btn-full">
            ${escapeHTML(t(lang, 'getStarted'))}
          </button>
        </div>
      </section>
    `,
    mount(container) {
      const btn = container.querySelector('#welcome-start-btn');
      btn?.addEventListener('click', onGetStarted);
    }
  };
}
