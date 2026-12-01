import { t } from '../i18n.js';
import { icons } from '../icons.js';
import { escapeHTML, formatFriendlyDate, formatTime } from '../utils.js';

/**
 * Reminder Review & Confirmation Screen.
 * Ensures voice-created reminders are explicitly reviewed, validated, and confirmed before saving.
 */
export function renderReminderReviewScreen({
  lang,
  preferences = { dateFormat: 'locale', timeFormat: '12h' },
  draft,
  isEditing = false,
  isSaved = false,
  validationError = '',
  onBack,
  onConfirmSave,
  onToggleEdit,
  onSaveEdit,
  onListen,
  onCancel,
  onViewReminders,
  onBackHome
}) {
  const title = draft?.title || '';
  const date = draft?.date || '';
  const time = draft?.time || '';
  const friendlyDate = formatFriendlyDate(date, lang, preferences.dateFormat);
  const friendlyTime = formatTime(time, preferences.timeFormat);
  const whenText = [friendlyDate, friendlyTime].filter(Boolean).join(', ');

  if (isSaved) {
    const bodyText = t(lang, 'reminderSavedBody')
      .replace('{title}', title)
      .replace('{when}', whenText);

    return {
      html: `
        <section class="screen-container message-review-screen" aria-labelledby="reminder-saved-heading">
          <div class="surface-card message-card" style="text-align:center;align-items:center;padding:36px 24px;">
            <div class="empty-state-icon" style="background-color:var(--success-bg);color:var(--success);width:76px;height:76px;">
              ${icons.checkCircle}
            </div>
            <h1 id="reminder-saved-heading" class="heading-display">${escapeHTML(t(lang, 'reminderSavedTitle'))}</h1>
            <p class="text-body" style="max-width:460px;">${escapeHTML(bodyText)}</p>
            <div class="message-quote-box" style="width:100%;text-align:left;">
              <div style="font-weight:700;margin-bottom:8px;">${escapeHTML(title)}</div>
              <div class="reminder-meta">
                <span class="reminder-meta-item">${icons.calendar}<span>${escapeHTML(friendlyDate)}</span></span>
                <span class="reminder-meta-item">${icons.clock}<span>${escapeHTML(friendlyTime)}</span></span>
              </div>
            </div>
            <div style="display:flex;flex-direction:column;gap:12px;width:100%;max-width:340px;">
              <button type="button" id="reminder-saved-view-btn" class="btn btn-primary btn-full">
                ${icons.bell}
                <span>${escapeHTML(t(lang, 'voiceReminderActionView'))}</span>
              </button>
              <button type="button" id="reminder-saved-home-btn" class="btn btn-secondary btn-full">
                ${icons.home}
                <span>${escapeHTML(t(lang, 'backToHome'))}</span>
              </button>
            </div>
          </div>
        </section>
      `,
      mount(container) {
        container.querySelector('#reminder-saved-view-btn')?.addEventListener('click', onViewReminders);
        container.querySelector('#reminder-saved-home-btn')?.addEventListener('click', onBackHome);
      }
    };
  }

  return {
    html: `
      <section class="screen-container message-review-screen" aria-labelledby="reminder-review-heading">
        <div class="screen-top-bar">
          <button type="button" id="reminder-review-back-btn" class="btn-back">
            ${icons.arrowLeft}
            <span>${escapeHTML(t(lang, 'back'))}</span>
          </button>
        </div>

        <header class="screen-header-block">
          <h1 id="reminder-review-heading" class="heading-display">${escapeHTML(t(lang, 'reminderReviewHeading'))}</h1>
          <p class="text-body text-support">${escapeHTML(t(lang, 'reminderReviewSupport'))}</p>
        </header>

        <div class="notice-box info" role="note">
          ${icons.info}
          <span>${escapeHTML(t(lang, 'reminderReviewNotice'))}</span>
        </div>

        ${validationError ? `
          <div class="notice-box error" role="alert">
            ${icons.alertCircle}
            <span>${escapeHTML(validationError)}</span>
          </div>
        ` : ''}

        ${isEditing ? `
          <form id="reminder-review-edit-form" class="surface-card message-card" novalidate>
            <div class="form-field">
              <label for="review-reminder-title" class="form-label">${escapeHTML(t(lang, 'reminderTitleLabel'))}</label>
              <input
                id="review-reminder-title"
                type="text"
                class="form-input"
                placeholder="${escapeHTML(t(lang, 'reminderTitlePlaceholder'))}"
                value="${escapeHTML(title)}"
                required
              />
            </div>

            <div class="reminder-form-grid">
              <div class="form-field">
                <label for="review-reminder-date" class="form-label">${escapeHTML(t(lang, 'reminderDateLabel'))}</label>
                <input
                  id="review-reminder-date"
                  type="date"
                  class="form-input"
                  value="${escapeHTML(date)}"
                  required
                />
              </div>

              <div class="form-field">
                <label for="review-reminder-time" class="form-label">${escapeHTML(t(lang, 'reminderTimeLabel'))}</label>
                <input
                  id="review-reminder-time"
                  type="time"
                  class="form-input"
                  value="${escapeHTML(time)}"
                  required
                />
              </div>
            </div>

            <div class="message-actions-row">
              <button type="submit" class="btn btn-primary">
                ${icons.check}
                <span>${escapeHTML(t(lang, 'save'))}</span>
              </button>
              <button type="button" id="cancel-reminder-edit-btn" class="btn btn-secondary">
                ${escapeHTML(t(lang, 'cancel'))}
              </button>
            </div>
          </form>
        ` : `
          <div class="surface-card message-card">
            <div class="message-meta-row">
              <span class="message-label">${escapeHTML(t(lang, 'labelReminderTask'))}</span>
              <span class="message-recipient">${escapeHTML(title)}</span>
            </div>

            <div class="reminder-meta">
              <span class="reminder-meta-item">
                ${icons.calendar}
                <span><strong>${escapeHTML(t(lang, 'labelReminderDate'))}:</strong> ${escapeHTML(friendlyDate)}</span>
              </span>
              <span class="reminder-meta-item">
                ${icons.clock}
                <span><strong>${escapeHTML(t(lang, 'labelReminderTime'))}:</strong> ${escapeHTML(friendlyTime)}</span>
              </span>
            </div>

            <div>
              <button type="button" id="listen-reminder-btn" class="btn btn-soft btn-sm">
                ${icons.volume}
                <span>${escapeHTML(t(lang, 'listenReminder'))}</span>
              </button>
            </div>

            <p class="text-important">${escapeHTML(t(lang, 'reminderReviewPrompt'))}</p>

            <div class="message-actions">
              <button type="button" id="yes-save-reminder-btn" class="btn btn-success btn-full" ${validationError ? 'disabled' : ''}>
                ${icons.check}
                <span>${escapeHTML(t(lang, 'yesSaveReminder'))}</span>
              </button>
              <div class="message-actions-row">
                <button type="button" id="edit-reminder-draft-btn" class="btn btn-secondary">
                  ${icons.edit}
                  <span>${escapeHTML(t(lang, 'editReminderBtn'))}</span>
                </button>
                <button type="button" id="cancel-reminder-draft-btn" class="btn btn-ghost" style="border:1px solid var(--border);border-radius:var(--radius-btn);">
                  ${escapeHTML(t(lang, 'cancel'))}
                </button>
              </div>
            </div>
          </div>
        `}
      </section>
    `,
    mount(container) {
      container.querySelector('#reminder-review-back-btn')?.addEventListener('click', onBack);
      container.querySelector('#yes-save-reminder-btn')?.addEventListener('click', onConfirmSave);
      container.querySelector('#edit-reminder-draft-btn')?.addEventListener('click', () => onToggleEdit(true));
      container.querySelector('#cancel-reminder-edit-btn')?.addEventListener('click', () => onToggleEdit(false));
      container.querySelector('#cancel-reminder-draft-btn')?.addEventListener('click', onCancel);
      container.querySelector('#listen-reminder-btn')?.addEventListener('click', onListen);

      if (isEditing) {
        container.querySelector('#review-reminder-title')?.focus();
      }

      container.querySelector('#reminder-review-edit-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const nextTitle = container.querySelector('#review-reminder-title')?.value.trim() || '';
        const nextDate = container.querySelector('#review-reminder-date')?.value || '';
        const nextTime = container.querySelector('#review-reminder-time')?.value || '';
        onSaveEdit({ title: nextTitle, date: nextDate, time: nextTime });
      });
    }
  };
}
