import { LANGUAGES, t } from '../i18n.js';
import { icons } from '../icons.js';
import { escapeHTML } from '../utils.js';

export function renderLanguageScreen({ selectedLang, showBack = false, onSelect, onContinue, onBack }) {
  const optionsHtml = LANGUAGES.map((option) => {
    const isSelected = option.id === selectedLang;
    return `
      <button
        type="button"
        class="language-card ${isSelected ? 'selected' : ''}"
        data-lang-id="${escapeHTML(option.id)}"
        role="radio"
        aria-checked="${isSelected ? 'true' : 'false'}"
      >
        <span class="language-card-text">
          <span class="language-card-title-row">
            <span class="language-card-title">${escapeHTML(option.title)}</span>
            ${option.nativeLabel ? `<span class="language-card-native" lang="hi">${escapeHTML(option.nativeLabel)}</span>` : ''}
          </span>
          <span class="language-card-desc">${escapeHTML(option.description)}</span>
        </span>
        <span class="language-check" aria-hidden="true">${icons.check}</span>
      </button>
    `;
  }).join('');

  return {
    html: `
      <section class="language-screen" aria-labelledby="lang-heading">
        ${showBack ? `
          <div>
            <button type="button" id="lang-back-btn" class="btn-back">
              ${icons.arrowLeft}
              <span>${escapeHTML(t(selectedLang, 'back'))}</span>
            </button>
          </div>
        ` : ''}

        <header class="language-header">
          <h1 id="lang-heading" class="heading-display">${escapeHTML(t(selectedLang, 'langHeading'))}</h1>
          <p class="text-body text-support">${escapeHTML(t(selectedLang, 'langSupport'))}</p>
        </header>

        <div class="language-options" role="radiogroup" aria-labelledby="lang-heading">
          ${optionsHtml}
        </div>

        <div>
          <button type="button" id="lang-continue-btn" class="btn btn-primary btn-full">
            ${escapeHTML(t(selectedLang, 'continueBtn'))}
          </button>
        </div>
      </section>
    `,
    mount(container) {
      container.querySelector('#lang-back-btn')?.addEventListener('click', onBack);
      container.querySelectorAll('.language-card').forEach((card) => {
        card.addEventListener('click', () => {
          const langId = card.getAttribute('data-lang-id');
          onSelect(langId);
        });
      });
      container.querySelector('#lang-continue-btn')?.addEventListener('click', onContinue);
    }
  };
}
