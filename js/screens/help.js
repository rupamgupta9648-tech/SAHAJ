import { t } from '../i18n.js';
import { icons } from '../icons.js';
import { escapeHTML } from '../utils.js';

export function renderHelpScreen({
  lang,
  selectedTopicId,
  isReadingTopic,
  onSelectTopic,
  onBackTopic,
  onHearTopic,
  onStopReading,
  onOpenFeature,
  onReplayWelcome
}) {
  const topics = t(lang, 'helpTopics') || [];
  const activeTopic = topics.find((item) => item.id === selectedTopicId) || null;

  if (activeTopic) {
    const stepsHtml = activeTopic.steps
      .map(
        (step, idx) => `
        <li class="help-step-item">
          <span class="help-step-num" aria-hidden="true">${idx + 1}</span>
          <span class="text-body">${escapeHTML(step)}</span>
        </li>
      `
      )
      .join('');

    return {
      html: `
        <section class="screen-container help-screen" aria-labelledby="help-detail-heading">
          <div class="screen-top-bar">
            <button type="button" id="help-topic-back-btn" class="btn-back">
              ${icons.arrowLeft}
              <span>${escapeHTML(t(lang, 'back'))}</span>
            </button>
          </div>

          <header class="screen-header-block">
            <h1 id="help-detail-heading" class="heading-display">${escapeHTML(activeTopic.title)}</h1>
          </header>

          <div class="surface-card" style="display:flex;flex-direction:column;gap:18px;">
            <div style="display:flex;flex-wrap:wrap;gap:10px;">
              ${isReadingTopic ? `
                <button type="button" id="help-stop-tts-btn" class="btn btn-danger-outline btn-sm">
                  ${icons.stop}
                  <span>${escapeHTML(t(lang, 'stopReading'))}</span>
                </button>
              ` : `
                <button type="button" id="help-hear-btn" class="btn btn-soft btn-sm">
                  ${icons.volume}
                  <span>${escapeHTML(t(lang, 'hearInstructions'))}</span>
                </button>
              `}

              ${activeTopic.actionScreen ? `
                <button type="button" id="help-try-feature-btn" class="btn btn-primary btn-sm">
                  <span>${escapeHTML(t(lang, 'tryFeatureBtn'))}</span>
                  ${icons.chevronRight}
                </button>
              ` : ''}
            </div>

            <ol class="help-steps-list">
              ${stepsHtml}
            </ol>
          </div>
        </section>
      `,
      mount(container) {
        container.querySelector('#help-topic-back-btn')?.addEventListener('click', onBackTopic);
        container.querySelector('#help-hear-btn')?.addEventListener('click', () => onHearTopic(activeTopic));
        container.querySelector('#help-stop-tts-btn')?.addEventListener('click', onStopReading);
        container.querySelector('#help-try-feature-btn')?.addEventListener('click', () => {
          onOpenFeature(activeTopic.actionScreen);
        });
      }
    };
  }

  const optionsHtml = topics
    .map(
      (topic, idx) => `
      <button type="button" class="help-option-btn" data-topic-id="${escapeHTML(topic.id)}">
        <span class="help-option-left">
          <span class="help-number" aria-hidden="true">${idx + 1}</span>
          <span class="text-important">${escapeHTML(topic.title)}</span>
        </span>
        <span aria-hidden="true" style="color:var(--brand-deep);">${icons.chevronRight}</span>
      </button>
    `
    )
    .join('');

  return {
    html: `
      <section class="screen-container help-screen" aria-labelledby="help-heading">
        <header class="screen-header-block">
          <h1 id="help-heading" class="heading-display">${escapeHTML(t(lang, 'helpHeading'))}</h1>
          <p class="text-body text-support">${escapeHTML(t(lang, 'helpSupport'))}</p>
        </header>

        <div class="help-options-list">
          ${optionsHtml}
        </div>

        <div style="margin-top:8px;text-align:center;">
          <button type="button" id="replay-welcome-btn" class="btn btn-ghost btn-sm">
            ${escapeHTML(t(lang, 'replayWelcome'))}
          </button>
        </div>
      </section>
    `,
    mount(container) {
      container.querySelectorAll('.help-option-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          onSelectTopic(btn.getAttribute('data-topic-id'));
        });
      });
      container.querySelector('#replay-welcome-btn')?.addEventListener('click', onReplayWelcome);
    }
  };
}
