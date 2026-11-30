import { t } from './i18n.js';

export function escapeHTML(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatTime12h(time24) {
  if (!time24 || !time24.includes(':')) return time24 || '';
  const [hStr, mStr] = time24.split(':');
  const h = parseInt(hStr, 10);
  const m = parseInt(mStr, 10);
  if (Number.isNaN(h) || Number.isNaN(m)) return time24;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function getTodayISO(offsetDays = 0, now = new Date()) {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offsetDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function formatFriendlyDate(dateISO, lang = 'en') {
  if (!dateISO) return '';
  const now = new Date();
  const todayISO = getTodayISO(0, now);
  const tmrISO = getTodayISO(1, now);

  if (dateISO === todayISO) return t(lang, 'todayLabel');
  if (dateISO === tmrISO) return t(lang, 'tomorrowLabel');

  const [y, m, d] = dateISO.split('-').map(Number);
  if (!y || !m || !d) return dateISO;
  const parsed = new Date(y, m - 1, d);
  return parsed.toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });
}

const VALIDATION_ERROR_KEYS = {
  missing_title: 'reminderValidationMissingTitle',
  invalid_date: 'reminderValidationInvalidDate',
  invalid_time: 'reminderValidationInvalidTime',
  past_datetime: 'reminderValidationPastDatetime',
  duplicate: 'reminderValidationDuplicate'
};

/**
 * Maps a store validation errorCode to a localized user-facing message.
 */
export function getReminderValidationMessage(lang, errorCode) {
  const key = VALIDATION_ERROR_KEYS[errorCode];
  return key ? t(lang, key) : '';
}
