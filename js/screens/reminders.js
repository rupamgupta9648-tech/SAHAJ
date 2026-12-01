import { t } from '../i18n.js';
import { icons } from '../icons.js';
import { getReminderStatus, REMINDER_CATEGORIES, normalizeReminderCategory } from '../store.js';
import { escapeHTML, formatFriendlyDate, formatTime, getTodayISO } from '../utils.js';

export function renderRemindersScreen({
  lang,
  preferences = { dateFormat: 'locale', timeFormat: '12h' },
  reminders,
  onAddClick,
  onSpeakReminder,
  onToggleComplete,
  onEditReminder,
  onDeleteReminder,
  onHistoryClick
}) {
  const listHtml = reminders.length
    ? `<div class="reminders-list">
        ${reminders
          .map((item) => {
            const status = getReminderStatus(item);
            const isCompleted = status === 'completed';
            const isOverdue = status === 'overdue';
            const badgeClass = isCompleted ? 'completed' : isOverdue ? 'overdue' : 'upcoming';
            const badgeIcon = isCompleted ? icons.checkCircle : isOverdue ? icons.alertCircle : icons.clock;
            const badgeLabel = isCompleted
              ? t(lang, 'statusCompleted')
              : isOverdue
                ? t(lang, 'statusOverdue')
                : t(lang, 'statusUpcoming');

            return `
              <article class="surface-card reminder-card ${isCompleted ? 'is-completed' : ''}" data-reminder-id="${escapeHTML(item.id)}">
                <div class="reminder-card-top">
                  <h2 class="reminder-title">${escapeHTML(item.title)}</h2>
                  <span class="status-badge ${badgeClass}">
                    ${badgeIcon}
                    <span>${escapeHTML(badgeLabel)}</span>
                  </span>
                </div>

                <div class="reminder-meta">
                  <span class="reminder-meta-item">
                    ${icons.calendar}
                    <span>${escapeHTML(formatFriendlyDate(item.date, lang, preferences.dateFormat))}</span>
                  </span>
                  <span class="reminder-meta-item">
                    ${icons.clock}
                    <span>${escapeHTML(formatTime(item.time, preferences.timeFormat))}</span>
                  </span>
                  <span class="reminder-category-badge">${escapeHTML(t(lang, `reminderCategory_${normalizeReminderCategory(item.category, item.title)}`))}</span>
                </div>

                <div class="reminder-actions">
                  <button type="button" class="btn btn-soft btn-sm js-toggle-reminder" data-id="${escapeHTML(item.id)}">
                    ${icons.check}
                    <span>${escapeHTML(isCompleted ? t(lang, 'markUpcoming') : t(lang, 'markComplete'))}</span>
                  </button>
                  <button type="button" class="btn btn-secondary btn-sm js-edit-reminder" data-id="${escapeHTML(item.id)}">
                    ${icons.edit}
                    <span>${escapeHTML(t(lang, 'editBtn'))}</span>
                  </button>
                  <button type="button" class="btn btn-danger-outline btn-sm js-delete-reminder" data-id="${escapeHTML(item.id)}">
                    ${icons.trash}
                    <span>${escapeHTML(t(lang, 'deleteBtn'))}</span>
                  </button>
                </div>
              </article>
            `;
          })
          .join('')}
      </div>`
    : `
      <div class="surface-card empty-state-card">
        <div class="empty-state-icon" aria-hidden="true">${icons.bell}</div>
        <h2 class="heading-section">${escapeHTML(t(lang, 'emptyRemindersTitle'))}</h2>
        <p class="text-body text-support">${escapeHTML(t(lang, 'emptyRemindersSubtitle'))}</p>
        <div style="margin-top:8px;">
          <button type="button" id="empty-speak-reminder-btn" class="btn btn-soft">
            ${icons.mic}
            <span>${escapeHTML(t(lang, 'speakReminderBtn'))}</span>
          </button>
        </div>
      </div>
    `;

  return {
    html: `
      <section class="screen-container reminders-screen" aria-labelledby="reminders-heading">
        <header class="screen-header-block">
          <h1 id="reminders-heading" class="heading-display">${escapeHTML(t(lang, 'remindersHeading'))}</h1>
          <p class="text-body text-support">${escapeHTML(t(lang, 'remindersSupport'))}</p>
        </header>

        <div>
          <button type="button" id="add-reminder-btn" class="btn btn-primary btn-full">
            <span>${escapeHTML(t(lang, 'addReminderBtn'))}</span>
          </button>
        </div>

        <button type="button" id="reminder-history-btn" class="btn btn-secondary btn-full">
          ${icons.clock}<span>${escapeHTML(t(lang, 'historyOpen'))}</span>
        </button>

        ${listHtml}

        <div class="notice-box info" role="note">
          ${icons.info}
          <span>${escapeHTML(t(lang, 'reminderStorageNote'))}</span>
        </div>
      </section>
    `,
    mount(container) {
      container.querySelector('#add-reminder-btn')?.addEventListener('click', onAddClick);
      container.querySelector('#reminder-history-btn')?.addEventListener('click', onHistoryClick);
      container.querySelector('#empty-speak-reminder-btn')?.addEventListener('click', onSpeakReminder);

      container.querySelectorAll('.js-toggle-reminder').forEach((btn) => {
        btn.addEventListener('click', () => onToggleComplete(btn.getAttribute('data-id')));
      });
      container.querySelectorAll('.js-edit-reminder').forEach((btn) => {
        btn.addEventListener('click', () => onEditReminder(btn.getAttribute('data-id')));
      });
      container.querySelectorAll('.js-delete-reminder').forEach((btn) => {
        btn.addEventListener('click', () => onDeleteReminder(btn.getAttribute('data-id')));
      });
    }
  };
}

export function renderReminderModal({ lang, initialReminder = null, onSave, onClose, onSpeakInstead }) {
  const isEdit = Boolean(initialReminder);
  const defaultDate = getTodayISO();
  const selectedCategory = initialReminder
    ? normalizeReminderCategory(initialReminder.category, initialReminder.title)
    : '';
  const categoryOptions = `
    <option value="" ${selectedCategory === '' ? 'selected' : ''}>${escapeHTML(t(lang, 'reminderCategory_auto'))}</option>
    ${REMINDER_CATEGORIES.map((category) => `
    <option value="${category}" ${selectedCategory === category ? 'selected' : ''}>
      ${escapeHTML(t(lang, `reminderCategory_${category}`))}
    </option>
  `).join('')}`;

  return {
    html: `
      <div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="reminder-modal-title">
        <div class="screen-top-bar" style="margin-bottom:16px;">
          <h2 id="reminder-modal-title" class="heading-section">
            ${escapeHTML(isEdit ? t(lang, 'modalEditReminder') : t(lang, 'modalAddReminder'))}
          </h2>
          <button type="button" id="close-reminder-modal" class="btn btn-ghost btn-sm" aria-label="${escapeHTML(t(lang, 'close'))}">
            ${icons.x}
          </button>
        </div>

        <form id="reminder-form" style="display:flex;flex-direction:column;gap:16px;" novalidate>
          <div id="reminder-form-error" class="notice-box error" role="alert" hidden>
            ${icons.alertCircle}
            <span id="reminder-form-error-text"></span>
          </div>

          <div class="form-field">
            <label for="reminder-title-input" class="form-label">${escapeHTML(t(lang, 'reminderTitleLabel'))}</label>
            <input
              id="reminder-title-input"
              type="text"
              class="form-input"
              placeholder="${escapeHTML(t(lang, 'reminderTitlePlaceholder'))}"
              value="${escapeHTML(initialReminder?.title || '')}"
              required
            />
          </div>

          <div class="form-field">
            <label for="reminder-category-input" class="form-label">${escapeHTML(t(lang, 'reminderCategoryLabel'))}</label>
            <select id="reminder-category-input" class="form-input">${categoryOptions}</select>
          </div>

          <div class="reminder-form-grid">
            <div class="form-field">
              <label for="reminder-date-input" class="form-label">${escapeHTML(t(lang, 'reminderDateLabel'))}</label>
              <input
                id="reminder-date-input"
                type="date"
                class="form-input"
                value="${escapeHTML(initialReminder?.date || defaultDate)}"
                required
              />
            </div>

            <div class="form-field">
              <label for="reminder-time-input" class="form-label">${escapeHTML(t(lang, 'reminderTimeLabel'))}</label>
              <input
                id="reminder-time-input"
                type="time"
                class="form-input"
                value="${escapeHTML(initialReminder?.time || '20:00')}"
                required
              />
            </div>
          </div>

          <div style="display:flex;flex-direction:column;gap:10px;margin-top:6px;">
            <button type="submit" class="btn btn-primary btn-full">
              ${icons.check}
              <span>${escapeHTML(t(lang, 'save'))}</span>
            </button>
            ${!isEdit ? `
              <button type="button" id="modal-speak-reminder-btn" class="btn btn-soft btn-full">
                ${icons.mic}
                <span>${escapeHTML(t(lang, 'speakReminderBtn'))}</span>
              </button>
            ` : ''}
            <button type="button" id="cancel-reminder-modal" class="btn btn-ghost btn-full">
              ${escapeHTML(t(lang, 'cancel'))}
            </button>
          </div>
        </form>
      </div>
    `,
    mount(modalRoot) {
      const titleInput = modalRoot.querySelector('#reminder-title-input');
      const dateInput = modalRoot.querySelector('#reminder-date-input');
      const timeInput = modalRoot.querySelector('#reminder-time-input');
      const categoryInput = modalRoot.querySelector('#reminder-category-input');
      const errorBox = modalRoot.querySelector('#reminder-form-error');
      const errorText = modalRoot.querySelector('#reminder-form-error-text');

      titleInput?.focus();

      const clearError = () => {
        if (errorBox) errorBox.hidden = true;
        if (errorText) errorText.textContent = '';
      };

      titleInput?.addEventListener('input', clearError);
      dateInput?.addEventListener('input', clearError);
      timeInput?.addEventListener('input', clearError);

      modalRoot.querySelector('#close-reminder-modal')?.addEventListener('click', onClose);
      modalRoot.querySelector('#cancel-reminder-modal')?.addEventListener('click', onClose);
      modalRoot.querySelector('#modal-speak-reminder-btn')?.addEventListener('click', onSpeakInstead);

      modalRoot.querySelector('#reminder-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const title = titleInput?.value.trim() || '';
        const date = dateInput?.value || '';
        const time = timeInput?.value || '';
        const category = categoryInput?.value || 'other';

        const result = onSave({ title, date, time, category });
        if (result && result.valid === false) {
          if (errorText) errorText.textContent = result.message || '';
          if (errorBox) errorBox.hidden = false;

          if (result.field === 'title') titleInput?.focus();
          else if (result.field === 'date') dateInput?.focus();
          else if (result.field === 'time') timeInput?.focus();
        }
      });
    }
  };
}
