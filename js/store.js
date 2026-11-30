/**
 * Persistent local storage store for SAHAJ.
 * Note: Reminders start completely empty (no fake reminders as real user data).
 */

import { getTodayISO } from './utils.js';

const STORAGE_KEYS = {
  LANG: 'sahaj_language',
  ONBOARDED: 'sahaj_onboarded',
  REMINDERS: 'sahaj_reminders',
  SENT_LOG: 'sahaj_simulated_messages'
};

export function isValidDateISO(dateStr) {
  if (typeof dateStr !== 'string') return false;
  const match = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return false;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

export function isValidTime24(timeStr) {
  if (typeof timeStr !== 'string') return false;
  const match = timeStr.match(/^(\d{2}):(\d{2})$/);
  if (!match) return false;
  const h = Number(match[1]);
  const m = Number(match[2]);
  return h >= 0 && h <= 23 && m >= 0 && m <= 59;
}

export function getReminderTimestamp(dateStr, timeStr) {
  if (!isValidDateISO(dateStr) || !isValidTime24(timeStr)) return NaN;
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = timeStr.split(':').map(Number);
  return new Date(y, m - 1, d, hh, mm, 0, 0).getTime();
}

export function isPastDateTime(dateStr, timeStr, now = new Date()) {
  const ts = getReminderTimestamp(dateStr, timeStr);
  if (Number.isNaN(ts)) return false;
  const currentMinuteStart = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    now.getHours(),
    now.getMinutes(),
    0,
    0
  ).getTime();
  return ts < currentMinuteStart;
}

export function getReminderStatus(reminder, now = new Date()) {
  if (reminder?.completed) return 'completed';
  const ts = getReminderTimestamp(reminder?.date, reminder?.time);
  if (!Number.isNaN(ts) && ts < now.getTime()) return 'overdue';
  return 'upcoming';
}

export function findDueReminders(reminders, now = new Date()) {
  const nowMs = now.getTime();
  return (reminders || [])
    .filter((item) => {
      if (!item || item.completed || item.notifiedAt) return false;
      const ts = getReminderTimestamp(item.date, item.time);
      return !Number.isNaN(ts) && ts <= nowMs;
    })
    .sort((a, b) => getReminderTimestamp(a.date, a.time) - getReminderTimestamp(b.date, b.time));
}

export function normalizeReminderTitle(title) {
  return String(title || '').trim().replace(/\s+/g, ' ').toLowerCase();
}

export function isDuplicateReminder(reminders, { title, date, time }, ignoreId = null) {
  const targetTitle = normalizeReminderTitle(title);
  if (!targetTitle || !date || !time) return false;
  return (reminders || []).some(
    (item) =>
      item.id !== ignoreId &&
      normalizeReminderTitle(item.title) === targetTitle &&
      item.date === date &&
      item.time === time
  );
}

export function validateReminderInput(
  { title, date, time },
  { existingReminders = [], ignoreId = null, allowPast = false, now = new Date() } = {}
) {
  if (!String(title || '').trim()) {
    return { valid: false, errorCode: 'missing_title' };
  }
  if (!isValidDateISO(date)) {
    return { valid: false, errorCode: 'invalid_date' };
  }
  if (!isValidTime24(time)) {
    return { valid: false, errorCode: 'invalid_time' };
  }
  if (!allowPast && isPastDateTime(date, time, now)) {
    return { valid: false, errorCode: 'past_datetime' };
  }
  if (isDuplicateReminder(existingReminders, { title, date, time }, ignoreId)) {
    return { valid: false, errorCode: 'duplicate' };
  }
  return { valid: true, errorCode: null };
}

function createMemoryStorage() {
  const mem = new Map();
  return {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k)
  };
}

function getStorage() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Fallback for restricted contexts or unit tests
  }
  return createMemoryStorage();
}

export function createStore(customStorage) {
  const storage = customStorage || getStorage();

  function readJSON(key, fallback) {
    try {
      const raw = storage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function writeJSON(key, value) {
    try {
      storage.setItem(key, JSON.stringify(value));
    } catch {
      // Ignore storage quota errors gracefully
    }
  }

  return {
    getLanguage() {
      const lang = storage.getItem(STORAGE_KEYS.LANG);
      return ['en', 'hi', 'hinglish'].includes(lang) ? lang : 'en';
    },

    setLanguage(lang) {
      if (['en', 'hi', 'hinglish'].includes(lang)) {
        storage.setItem(STORAGE_KEYS.LANG, lang);
      }
    },

    isOnboarded() {
      return storage.getItem(STORAGE_KEYS.ONBOARDED) === 'true';
    },

    setOnboarded(value) {
      storage.setItem(STORAGE_KEYS.ONBOARDED, value ? 'true' : 'false');
    },

    getReminders() {
      const list = readJSON(STORAGE_KEYS.REMINDERS, []);
      return Array.isArray(list) ? list : [];
    },

    addReminder({ title, date, time, language = 'en' }) {
      const reminders = this.getReminders();
      const nowIso = new Date().toISOString();
      const item = {
        id: `rem_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        title: String(title || '').trim(),
        date: date || getTodayISO(),
        time: time || '09:00',
        language: ['en', 'hi', 'hinglish'].includes(language) ? language : 'en',
        completed: false,
        completedAt: null,
        notifiedAt: null,
        createdAt: nowIso,
        updatedAt: nowIso
      };
      const updated = [item, ...reminders];
      writeJSON(STORAGE_KEYS.REMINDERS, updated);
      return item;
    },

    updateReminder(id, patch) {
      const reminders = this.getReminders();
      let updatedItem = null;
      const nowIso = new Date().toISOString();
      const next = reminders.map((item) => {
        if (item.id !== id) return item;
        const scheduleChanged =
          (patch.date !== undefined && patch.date !== item.date) ||
          (patch.time !== undefined && patch.time !== item.time);
        const nextCompleted = patch.completed !== undefined ? Boolean(patch.completed) : Boolean(item.completed);
        let nextCompletedAt = item.completedAt || null;
        if (patch.completed === true && !item.completed) {
          nextCompletedAt = patch.completedAt || nowIso;
        } else if (patch.completed === false) {
          nextCompletedAt = null;
        }
        updatedItem = {
          ...item,
          ...patch,
          completed: nextCompleted,
          completedAt: nextCompletedAt,
          notifiedAt:
            patch.notifiedAt !== undefined
              ? patch.notifiedAt
              : scheduleChanged
                ? null
                : item.notifiedAt || null,
          updatedAt: nowIso
        };
        return updatedItem;
      });
      writeJSON(STORAGE_KEYS.REMINDERS, next);
      return updatedItem;
    },

    markReminderNotified(id, timestampISO = new Date().toISOString()) {
      return this.updateReminder(id, { notifiedAt: timestampISO });
    },

    clearCompletedReminders() {
      const reminders = this.getReminders();
      const activeOnly = reminders.filter((r) => !r.completed);
      writeJSON(STORAGE_KEYS.REMINDERS, activeOnly);
      return reminders.length - activeOnly.length;
    },

    deleteReminder(id) {
      const reminders = this.getReminders();
      const deleted = reminders.find((r) => r.id === id) || null;
      const next = reminders.filter((r) => r.id !== id);
      writeJSON(STORAGE_KEYS.REMINDERS, next);
      return deleted;
    },

    restoreReminder(reminder) {
      if (!reminder) return;
      const reminders = this.getReminders();
      if (!reminders.some((r) => r.id === reminder.id)) {
        writeJSON(STORAGE_KEYS.REMINDERS, [reminder, ...reminders]);
      }
    },

    recordSimulatedMessage({ recipient, message }) {
      const log = readJSON(STORAGE_KEYS.SENT_LOG, []);
      const entry = {
        id: `msg_${Date.now()}`,
        recipient,
        message,
        simulated: true,
        confirmedAt: new Date().toISOString()
      };
      writeJSON(STORAGE_KEYS.SENT_LOG, [entry, ...log].slice(0, 20));
      return entry;
    }
  };
}

export const store = createStore();
