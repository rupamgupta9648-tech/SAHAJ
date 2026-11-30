import { t } from '../i18n.js';
import { icons } from '../icons.js';
import { escapeHTML } from '../utils.js';

export function renderMessageReviewScreen({
  lang,
  draft,
  isEditing,
  isSent,
  onBack,
  onSendConfirm,
  onToggleEdit,
  onSaveEdit,
  onListen,
  onCancel,
  onBackHome
}) {
  const recipient = draft?.recipient || (lang === 'hi' ? 'बेटी' : 'Daughter');
  const message = draft?.message || '';

  if (isSent) {
    const bodyText = t(lang, 'messageSentBody').replace('{recipient}', recipient);
    return {
      html: `
        <section class="screen-container message-review-screen" aria-labelledby="msg-sent-heading">
          <div class="surface-card message-card" style="text-align:center;align-items:center;padding:36px 24px;">
            <div class="empty-state-icon" style="background-color:var(--success-bg);color:var(--success);width:76px;height:76px;">
              ${icons.checkCircle}
            </div>
            <h1 id="msg-sent-heading" class="heading-display">${escapeHTML(t(lang, 'messageSentTitle'))}</h1>
            <p class="text-body" style="max-width:460px;">${escapeHTML(bodyText)}</p>
            <div class="message-quote-box" style="width:100%;text-align:left;">
              <div class="text-support" style="margin-bottom:6px;font-weight:600;">
                ${escapeHTML(t(lang, 'labelTo'))}: ${escapeHTML(recipient)}
              </div>
              <div>“${escapeHTML(message)}”</div>
            </div>
            <button type="button" id="msg-home-btn" class="btn btn-primary btn-full" style="max-width:340px;">
              ${icons.home}
              <span>${escapeHTML(t(lang, 'backToHome'))}</span>
            </button>
          </div>
        </section>
      `,
      mount(container) {
        container.querySelector('#msg-home-btn')?.addEventListener('click', onBackHome);
      }
    };
  }

  return {
    html: `
      <section class="screen-container message-review-screen" aria-labelledby="review-heading">
        <div class="screen-top-bar">
          <button type="button" id="review-back-btn" class="btn-back">
            ${icons.arrowLeft}
            <span>${escapeHTML(t(lang, 'back'))}</span>
          </button>
        </div>

        <header class="screen-header-block">
          <h1 id="review-heading" class="heading-display">${escapeHTML(t(lang, 'reviewHeading'))}</h1>
          <p class="text-body text-support">${escapeHTML(t(lang, 'reviewSupport'))}</p>
        </header>

        <div class="notice-box info" role="note">
          ${icons.info}
          <span>${escapeHTML(t(lang, 'simulatedMessageBanner'))}</span>
        </div>

        ${isEditing ? `
          <form id="message-edit-form" class="surface-card message-card">
            <div class="form-field">
              <label for="edit-recipient-input" class="form-label">${escapeHTML(t(lang, 'editRecipientLabel'))}</label>
              <input id="edit-recipient-input" type="text" class="form-input" value="${escapeHTML(recipient)}" required />
            </div>
            <div class="form-field">
              <label for="edit-message-input" class="form-label">${escapeHTML(t(lang, 'editMessageLabel'))}</label>
              <textarea id="edit-message-input" class="form-textarea" required>${escapeHTML(message)}</textarea>
            </div>
            <div class="message-actions-row">
              <button type="submit" class="btn btn-primary">
                ${icons.check}
                <span>${escapeHTML(t(lang, 'save'))}</span>
              </button>
              <button type="button" id="cancel-edit-btn" class="btn btn-secondary">
                ${escapeHTML(t(lang, 'cancel'))}
              </button>
            </div>
          </form>
        ` : `
          <div class="surface-card message-card">
            <div class="message-meta-row">
              <span class="message-label">${escapeHTML(t(lang, 'labelTo'))}</span>
              <span class="message-recipient">${escapeHTML(recipient)}</span>
            </div>

            <div class="form-field">
              <span class="message-label">${escapeHTML(t(lang, 'labelYourMessage'))}</span>
              <div class="message-quote-box">“${escapeHTML(message)}”</div>
            </div>

            <div>
              <button type="button" id="listen-msg-btn" class="btn btn-soft btn-sm">
                ${icons.volume}
                <span>${escapeHTML(t(lang, 'listenMessage'))}</span>
              </button>
            </div>

            <p class="text-important">${escapeHTML(t(lang, 'reviewPrompt'))}</p>

            <div class="message-actions">
              <button type="button" id="yes-send-btn" class="btn btn-success btn-full">
                ${icons.check}
                <span>${escapeHTML(t(lang, 'yesSendMessage'))}</span>
              </button>
              <div class="message-actions-row">
                <button type="button" id="edit-msg-btn" class="btn btn-secondary">
                  ${icons.edit}
                  <span>${escapeHTML(t(lang, 'editMessage'))}</span>
                </button>
                <button type="button" id="cancel-msg-btn" class="btn btn-ghost" style="border:1px solid var(--border);border-radius:var(--radius-btn);">
                  ${escapeHTML(t(lang, 'cancel'))}
                </button>
              </div>
            </div>
          </div>
        `}
      </section>
    `,
    mount(container) {
      container.querySelector('#review-back-btn')?.addEventListener('click', onBack);
      container.querySelector('#yes-send-btn')?.addEventListener('click', onSendConfirm);
      container.querySelector('#edit-msg-btn')?.addEventListener('click', () => onToggleEdit(true));
      container.querySelector('#cancel-edit-btn')?.addEventListener('click', () => onToggleEdit(false));
      container.querySelector('#cancel-msg-btn')?.addEventListener('click', onCancel);
      container.querySelector('#listen-msg-btn')?.addEventListener('click', onListen);

      container.querySelector('#message-edit-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const nextRecipient = container.querySelector('#edit-recipient-input')?.value.trim() || recipient;
        const nextMsg = container.querySelector('#edit-message-input')?.value.trim() || message;
        if (nextMsg) {
          onSaveEdit({ recipient: nextRecipient, message: nextMsg });
        }
      });
    }
  };
}
