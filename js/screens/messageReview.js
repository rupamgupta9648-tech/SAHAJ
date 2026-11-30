import { t } from '../i18n.js';
import { icons } from '../icons.js';
import { escapeHTML } from '../utils.js';

export function renderMessageReviewScreen({
  lang,
  draft,
  isEditing,
  isSent,
  isSending = false,
  recipientConsentConfirmed = false,
  messageOutcomeUnknown = false,
  messageRetryable = false,
  messageStatus = null,
  messageError = '',
  onBack,
  onSendConfirm,
  onToggleEdit,
  onSaveEdit,
  onRecipientConsentChange,
  onListen,
  onCancel,
  onBackHome
}) {
  const recipient = draft?.recipient || (lang === 'hi' ? 'बेटी' : 'Daughter');
  const message = draft?.message || '';
  const recipientPhone = draft?.recipientPhone || '';
  const channel = draft?.channel === 'whatsapp' ? 'whatsapp' : 'sms';
  const validPhone = /^\+[1-9]\d{7,14}$/.test(recipientPhone);
  const canSend = validPhone && recipientConsentConfirmed && !isSending && !messageOutcomeUnknown;

  if (isSent) {
    const deliveryFailed = messageStatus === 'failed';
    const bodyText = t(lang, deliveryFailed ? 'messageFailedBody' : 'messageSentBody')
      .replace('{recipient}', recipient);
    return {
      html: `
        <section class="screen-container message-review-screen" aria-labelledby="msg-sent-heading">
          <div class="surface-card message-card" style="text-align:center;align-items:center;padding:36px 24px;">
            <div class="empty-state-icon" style="background-color:${deliveryFailed ? 'var(--error-bg)' : 'var(--success-bg)'};color:${deliveryFailed ? 'var(--error)' : 'var(--success)'};width:76px;height:76px;">
              ${deliveryFailed ? icons.alertCircle : icons.checkCircle}
            </div>
            <h1 id="msg-sent-heading" class="heading-display">${escapeHTML(t(lang, deliveryFailed ? 'messageFailedTitle' : 'messageSentTitle'))}</h1>
            <p class="text-body" style="max-width:460px;">${escapeHTML(bodyText)}</p>
            <p class="text-support" id="message-delivery-status" role="status">
              ${escapeHTML(t(lang, `messageStatus_${messageStatus || 'pending'}`))}
            </p>
            <div class="message-quote-box" style="width:100%;text-align:left;">
              <div class="text-support" style="margin-bottom:6px;font-weight:600;">
                ${escapeHTML(t(lang, 'labelTo'))}: ${escapeHTML(recipient)} (${escapeHTML(recipientPhone)})
              </div>
              <div class="text-support" style="margin-bottom:6px;">${escapeHTML(t(lang, `messageChannel_${channel}`))}</div>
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
          <button type="button" id="review-back-btn" class="btn-back" ${isSending ? 'disabled' : ''}>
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
          <span>${escapeHTML(t(lang, 'messageSetupNotice'))}</span>
        </div>

        ${isEditing ? `
          <form id="message-edit-form" class="surface-card message-card">
            <div class="form-field">
              <label for="edit-recipient-input" class="form-label">${escapeHTML(t(lang, 'editRecipientLabel'))}</label>
              <input id="edit-recipient-input" type="text" class="form-input" value="${escapeHTML(recipient)}" />
            </div>
            <div class="form-field">
              <label for="edit-recipient-phone-input" class="form-label">${escapeHTML(t(lang, 'recipientPhoneLabel'))}</label>
              <input id="edit-recipient-phone-input" type="tel" class="form-input" value="${escapeHTML(recipientPhone)}" placeholder="+14155552671" autocomplete="tel" required />
              <small class="text-support">${escapeHTML(t(lang, 'recipientPhoneHint'))}</small>
            </div>
            <div class="form-field">
              <label for="edit-message-channel" class="form-label">${escapeHTML(t(lang, 'messageChannelLabel'))}</label>
              <select id="edit-message-channel" class="form-input">
                <option value="sms" ${channel === 'sms' ? 'selected' : ''}>${escapeHTML(t(lang, 'messageChannel_sms'))}</option>
                <option value="whatsapp" ${channel === 'whatsapp' ? 'selected' : ''}>${escapeHTML(t(lang, 'messageChannel_whatsapp'))}</option>
              </select>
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
              <span class="message-recipient">${escapeHTML(recipient)}${validPhone ? ` (${escapeHTML(recipientPhone)})` : ''}</span>
            </div>
            <div class="text-support">${escapeHTML(t(lang, `messageChannel_${channel}`))}</div>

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
            ${messageError ? `<div class="notice-box error" role="alert">${icons.info}<span>${escapeHTML(messageError)}</span></div>` : ''}
            ${!validPhone ? `<p class="text-support">${escapeHTML(t(lang, 'recipientPhoneRequired'))}</p>` : ''}
            ${messageOutcomeUnknown ? `<p class="notice-box error" role="alert">${icons.alertCircle}<span>${escapeHTML(t(lang, 'messageOutcomeUnknownLock'))}</span></p>` : `
              <label class="form-field" for="recipient-consent-checkbox" style="display:flex;align-items:flex-start;gap:12px;">
                <input id="recipient-consent-checkbox" type="checkbox" ${recipientConsentConfirmed ? 'checked' : ''} ${isSending ? 'disabled' : ''} />
                <span>${escapeHTML(t(lang, 'recipientConsentCheckbox'))}</span>
              </label>
            `}

            <div class="message-actions">
              <button type="button" id="yes-send-btn" class="btn btn-success btn-full" ${!canSend ? 'disabled' : ''}>
                ${icons.check}
                <span>${escapeHTML(t(lang, isSending ? 'messageSending' : messageRetryable ? 'retryMessage' : 'yesSendMessage'))}</span>
              </button>
              <div class="message-actions-row">
                <button type="button" id="edit-msg-btn" class="btn btn-secondary" ${(isSending || messageOutcomeUnknown) ? 'disabled' : ''}>
                  ${icons.edit}
                  <span>${escapeHTML(t(lang, 'editMessage'))}</span>
                </button>
                <button type="button" id="cancel-msg-btn" class="btn btn-ghost" style="border:1px solid var(--border);border-radius:var(--radius-btn);" ${isSending ? 'disabled' : ''}>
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
      container.querySelector('#recipient-consent-checkbox')?.addEventListener('change', (event) => {
        onRecipientConsentChange(event.currentTarget.checked);
      });
      container.querySelector('#yes-send-btn')?.addEventListener('click', onSendConfirm);
      container.querySelector('#edit-msg-btn')?.addEventListener('click', () => onToggleEdit(true));
      container.querySelector('#cancel-edit-btn')?.addEventListener('click', () => onToggleEdit(false));
      container.querySelector('#cancel-msg-btn')?.addEventListener('click', onCancel);
      container.querySelector('#listen-msg-btn')?.addEventListener('click', onListen);

      container.querySelector('#message-edit-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const nextRecipient = container.querySelector('#edit-recipient-input')?.value.trim() || recipient;
        const nextRecipientPhone = container.querySelector('#edit-recipient-phone-input')?.value.trim() || '';
        const nextChannel = container.querySelector('#edit-message-channel')?.value === 'whatsapp' ? 'whatsapp' : 'sms';
        const nextMsg = container.querySelector('#edit-message-input')?.value.trim() || message;
        if (nextMsg && /^\+[1-9]\d{7,14}$/.test(nextRecipientPhone)) {
          onSaveEdit({
            recipient: nextRecipient,
            recipientPhone: nextRecipientPhone,
            channel: nextChannel,
            message: nextMsg
          });
        }
      });
    }
  };
}
