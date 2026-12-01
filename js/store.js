/**
 * Persistent local storage store for SAHAJ.
 * Note: Reminders start completely empty (no fake reminders as real user data).
 */

import { getTodayISO } from './utils.js';
import { DEFAULT_PREFERENCES, normalizePreferences } from './preferences.js';

const STORAGE_KEYS = {
  LANG: 'sahaj_language',
  ONBOARDED: 'sahaj_onboarded',
  REMINDERS: 'sahaj_reminders',
  REMINDER_HISTORY: 'sahaj_reminder_history',
  REMINDER_HISTORY_MIGRATED: 'sahaj_reminder_history_migrated',
  REMINDER_HISTORY_CLEARED_AT: 'sahaj_reminder_history_cleared_at',
  PREFERENCES: 'sahaj_preferences'
};

export const REMINDER_CATEGORIES = ['health', 'appointments', 'household', 'personal', 'other'];
export const REMINDER_HISTORY_TYPES = ['created', 'completed', 'reopened', 'edited', 'deleted', 'restored', 'overdue'];

export function inferReminderCategory(title = '') {
  const text = String(title || '').toLocaleLowerCase();
  if (/\b(medicine|medication|doctor|hospital|health|pill|tablet|dawai|dava|doctor|दवा|दवाई|डॉक्टर)\b/u.test(text)) {
    return 'health';
  }
  if (/\b(appointment|meeting|dentist|visit|interview|consultation|अपॉइंटमेंट|मुलाकात|बैठक)\b/u.test(text)) {
    return 'appointments';
  }
  if (/\b(clean|laundry|grocery|shopping|cook|repair|bill|rent|घर|सफाई|किराना|बिजली)\b/u.test(text)) {
    return 'household';
  }
  if (/\b(call|birthday|exercise|walk|read|personal|friend|family|कॉल|जन्मदिन|व्यायाम|दोस्त|परिवार)\b/u.test(text)) {
    return 'personal';
  }
  return 'other';
}

export function normalizeReminderCategory(category, title = '') {
  return REMINDER_CATEGORIES.includes(category) ? category : inferReminderCategory(title);
}

function makeHistoryId() {
  if (typeof globalThis.crypto?.randomUUID === 'function') return `hist_${globalThis.crypto.randomUUID()}`;
  return `hist_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
}

function localDateISO(timestamp) {
  const date = new Date(timestamp);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function filterReminderHistory(events, {
  search = '',
  date = '',
  status = 'all',
  category = 'all',
  sort = 'newest'
} = {}) {
  const query = String(search).trim().toLocaleLowerCase();
  return (Array.isArray(events) ? events : [])
    .filter((event) => {
      if (date && localDateISO(event.occurredAt) !== date) return false;
      if (status !== 'all' && event.type !== status) return false;
      if (category !== 'all' && event.category !== category) return false;
      if (query && ![
        event.title,
        event.type,
        event.category,
        event.date,
        event.time
      ].some((value) => String(value || '').toLocaleLowerCase().includes(query))) return false;
      return true;
    })
    .sort((a, b) => sort === 'oldest'
      ? a.occurredAt - b.occurredAt || a.id.localeCompare(b.id)
      : b.occurredAt - a.occurredAt || b.id.localeCompare(a.id));
}

export function buildReminderDashboard(reminders = [], events = [], {
  search = '',
  date = '',
  status = 'all',
  category = 'all',
  sort = 'newest',
  now = new Date()
} = {}) {
  const currentReminders = Array.isArray(reminders) ? reminders : [];
  const history = Array.isArray(events) ? events : [];
  const reminderById = new Map(currentReminders.map((reminder) => [reminder.id, reminder]));
  const states = new Map(currentReminders.map((reminder) => [reminder.id, getReminderStatus(reminder, now)]));
  const createdIds = new Set(
    history.filter((event) => event.type === 'created').map((event) => event.reminderId).filter(Boolean)
  );
  currentReminders.forEach((reminder) => createdIds.add(reminder.id));
  const metrics = {
    totalCreated: createdIds.size,
    completed: currentReminders.filter((reminder) => states.get(reminder.id) === 'completed').length,
    pending: currentReminders.filter((reminder) => states.get(reminder.id) === 'upcoming').length,
    overdue: currentReminders.filter((reminder) => states.get(reminder.id) === 'overdue').length
  };
  const query = String(search).trim().toLocaleLowerCase();
  const matchingEvents = history.filter((event) => {
    if (date && localDateISO(event.occurredAt) !== date) return false;
    if (category !== 'all' && event.category !== category) return false;
    const reminderStatus = reminderById.has(event.reminderId)
      ? states.get(event.reminderId)
      : 'deleted';
    if (status !== 'all' && reminderStatus !== status) return false;
    if (query && ![
      event.title,
      event.type,
      event.category,
      event.date,
      event.time
    ].some((value) => String(value || '').toLocaleLowerCase().includes(query))) return false;
    return true;
  }).sort((a, b) => sort === 'oldest'
    ? a.occurredAt - b.occurredAt || a.id.localeCompare(b.id)
    : b.occurredAt - a.occurredAt || b.id.localeCompare(a.id));

  const activityDays = date
    ? [date]
    : Array.from({ length: 7 }, (_, index) => localDateISO(
      new Date(now.getFullYear(), now.getMonth(), now.getDate() - (6 - index)).getTime()
    ));
  const activityCounts = new Map(activityDays.map((day) => [day, 0]));
  for (const event of matchingEvents) {
    const day = localDateISO(event.occurredAt);
    if (activityCounts.has(day)) activityCounts.set(day, activityCounts.get(day) + 1);
  }
  const activity = activityDays.map((day) => ({ date: day, count: activityCounts.get(day) }));
  const recentEvents = matchingEvents.slice(0, 10).map((event) => ({
    ...event,
    reminderStatus: reminderById.has(event.reminderId)
      ? states.get(event.reminderId)
      : 'deleted'
  }));

  return {
    metrics,
    activity,
    recentEvents,
    filteredEventCount: matchingEvents.length,
    totalEvents: history.length
  };
}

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
      return true;
    } catch {
      return false;
    }
  }

  return {
    getLanguage() {
      const saved = readJSON(STORAGE_KEYS.PREFERENCES, null);
      if (saved && ['en', 'hi', 'hinglish'].includes(saved.language)) return saved.language;
      const lang = storage.getItem(STORAGE_KEYS.LANG);
      return ['en', 'hi', 'hinglish'].includes(lang) ? lang : DEFAULT_PREFERENCES.language;
    },

    setLanguage(lang) {
      if (!['en', 'hi', 'hinglish'].includes(lang)) return null;
      return this.updatePreferences({ language: lang });
    },

    getPreferences() {
      return normalizePreferences(
        readJSON(STORAGE_KEYS.PREFERENCES, {}),
        storage.getItem(STORAGE_KEYS.LANG)
      );
    },

    updatePreferences(patch = {}) {
      const current = this.getPreferences();
      const next = normalizePreferences({ ...current, ...patch }, current.language);
      let previousPreferences;
      let previousLanguage;
      try {
        previousPreferences = storage.getItem(STORAGE_KEYS.PREFERENCES);
        previousLanguage = storage.getItem(STORAGE_KEYS.LANG);
        if (!writeJSON(STORAGE_KEYS.PREFERENCES, next)) throw new Error('preference_write_failed');
        storage.setItem(STORAGE_KEYS.LANG, next.language);
        const savedPreferences = readJSON(STORAGE_KEYS.PREFERENCES, null);
        if (JSON.stringify(savedPreferences) !== JSON.stringify(next) ||
            storage.getItem(STORAGE_KEYS.LANG) !== next.language) {
          throw new Error('preference_verification_failed');
        }
        return next;
      } catch {
        try {
          if (previousPreferences === null) storage.removeItem(STORAGE_KEYS.PREFERENCES);
          else if (previousPreferences !== undefined) storage.setItem(STORAGE_KEYS.PREFERENCES, previousPreferences);
          if (previousLanguage === null) storage.removeItem(STORAGE_KEYS.LANG);
          else if (previousLanguage !== undefined) storage.setItem(STORAGE_KEYS.LANG, previousLanguage);
        } catch {
          return null;
        }
        return null;
      }
    },

    resetPreferences() {
      const defaults = normalizePreferences(DEFAULT_PREFERENCES);
      try {
        if (!writeJSON(STORAGE_KEYS.PREFERENCES, defaults)) return null;
        storage.setItem(STORAGE_KEYS.LANG, defaults.language);
        const savedPreferences = readJSON(STORAGE_KEYS.PREFERENCES, null);
        return JSON.stringify(savedPreferences) === JSON.stringify(defaults) &&
          storage.getItem(STORAGE_KEYS.LANG) === defaults.language
          ? defaults
          : null;
      } catch {
        return null;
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
      return Array.isArray(list)
        ? list.map((item) => ({
          ...item,
          category: normalizeReminderCategory(item.category, item.title)
        }))
        : [];
    },

    getReminderHistory() {
      const history = readJSON(STORAGE_KEYS.REMINDER_HISTORY, []);
      if (storage.getItem(STORAGE_KEYS.REMINDER_HISTORY_MIGRATED) !== 'true') {
        const existing = new Set(
          (Array.isArray(history) ? history : [])
            .map((event) => event.dedupeKey)
            .filter(Boolean)
        );
        for (const reminder of this.getReminders()) {
          const createdKey = `created:${reminder.id}`;
          if (!existing.has(createdKey)) {
            const createdAt = Date.parse(reminder.createdAt);
            this.recordHistoryEvent(
              'created',
              reminder,
              { dedupeKey: createdKey },
              Number.isFinite(createdAt) ? createdAt : Date.now()
            );
            existing.add(createdKey);
          }
          if (reminder.completed && reminder.completedAt) {
            const completedKey = `completed:${reminder.id}:${reminder.completedAt}`;
            if (!existing.has(completedKey)) {
              this.recordHistoryEvent(
                'completed',
                reminder,
                { dedupeKey: completedKey },
                Date.parse(reminder.completedAt) || Date.now()
              );
              existing.add(completedKey);
            }
          }
        }
        storage.setItem(STORAGE_KEYS.REMINDER_HISTORY_MIGRATED, 'true');
      }
      this.recordOverdueReminders();
      const updatedHistory = readJSON(STORAGE_KEYS.REMINDER_HISTORY, []);
      return Array.isArray(updatedHistory) ? updatedHistory : [];
    },

    clearReminderHistory() {
      try {
        storage.setItem(STORAGE_KEYS.REMINDER_HISTORY_MIGRATED, 'true');
        storage.setItem(STORAGE_KEYS.REMINDER_HISTORY_CLEARED_AT, String(Date.now()));
        storage.setItem(STORAGE_KEYS.REMINDER_HISTORY, '[]');
        const cleared = storage.getItem(STORAGE_KEYS.REMINDER_HISTORY) === '[]' &&
          storage.getItem(STORAGE_KEYS.REMINDER_HISTORY_MIGRATED) === 'true' &&
          Number.isFinite(Number(storage.getItem(STORAGE_KEYS.REMINDER_HISTORY_CLEARED_AT)));
        return { ok: cleared, reason: cleared ? null : 'storage_verification_failed' };
      } catch {
        return { ok: false, reason: 'storage_write_failed' };
      }
    },

    recordOverdueReminders(now = new Date()) {
      const history = readJSON(STORAGE_KEYS.REMINDER_HISTORY, []);
      const events = Array.isArray(history) ? history : [];
      const seen = new Set(events.map((event) => event.dedupeKey).filter(Boolean));
      const historyClearedAt = Number(storage.getItem(STORAGE_KEYS.REMINDER_HISTORY_CLEARED_AT) || 0);
      const reminders = this.getReminders();
      let changed = false;
      for (const reminder of reminders) {
        if (reminder.completed) continue;
        const scheduledAt = getReminderTimestamp(reminder.date, reminder.time);
        if (!Number.isFinite(scheduledAt) || scheduledAt >= now.getTime()) continue;
        if (historyClearedAt && scheduledAt <= historyClearedAt) continue;
        const dedupeKey = `overdue:${reminder.id}:${reminder.date}:${reminder.time}`;
        if (seen.has(dedupeKey)) continue;
        events.push({
          id: makeHistoryId(),
          dedupeKey,
          reminderId: reminder.id,
          title: reminder.title,
          date: reminder.date,
          time: reminder.time,
          category: normalizeReminderCategory(reminder.category, reminder.title),
          type: 'overdue',
          occurredAt: now.getTime()
        });
        seen.add(dedupeKey);
        changed = true;
      }
      if (changed) writeJSON(STORAGE_KEYS.REMINDER_HISTORY, events);
      return changed;
    },

    addReminder({ title, date, time, language = 'en', category }) {
      const reminders = this.getReminders();
      const nowIso = new Date().toISOString();
      const item = {
        id: `rem_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        title: String(title || '').trim(),
        date: date || getTodayISO(),
        time: time || '09:00',
        category: normalizeReminderCategory(category, title),
        language: ['en', 'hi', 'hinglish'].includes(language) ? language : 'en',
        completed: false,
        completedAt: null,
        notifiedAt: null,
        createdAt: nowIso,
        updatedAt: nowIso
      };
      const updated = [item, ...reminders];
      writeJSON(STORAGE_KEYS.REMINDERS, updated);
      this.recordHistoryEvent('created', item, { dedupeKey: `created:${item.id}` }, new Date(nowIso).getTime());
      return item;
    },

    recordHistoryEvent(type, reminder, extra = {}, occurredAt = Date.now()) {
      if (!REMINDER_HISTORY_TYPES.includes(type) || !reminder?.id) return null;
      const history = readJSON(STORAGE_KEYS.REMINDER_HISTORY, []);
      const events = Array.isArray(history) ? history : [];
      if (extra.dedupeKey && events.some((event) => event.dedupeKey === extra.dedupeKey)) {
        return events.find((event) => event.dedupeKey === extra.dedupeKey) || null;
      }
      const event = {
        id: makeHistoryId(),
        reminderId: reminder.id,
        title: String(reminder.title || ''),
        date: reminder.date || '',
        time: reminder.time || '',
        category: normalizeReminderCategory(reminder.category, reminder.title),
        type,
        occurredAt,
        ...extra
      };
      events.push(event);
      writeJSON(STORAGE_KEYS.REMINDER_HISTORY, events);
      return event;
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
        const category = patch.category !== undefined
          ? normalizeReminderCategory(patch.category, patch.title ?? item.title)
          : patch.title !== undefined && patch.title !== item.title
            ? inferReminderCategory(patch.title)
            : normalizeReminderCategory(item.category, item.title);
        updatedItem = {
          ...item,
          ...patch,
          category,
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
      if (updatedItem) {
        const original = reminders.find((item) => item.id === id);
        const completedChanged = Boolean(original?.completed) !== Boolean(updatedItem.completed);
        if (completedChanged) {
          this.recordHistoryEvent(
            updatedItem.completed ? 'completed' : 'reopened',
            updatedItem,
            { dedupeKey: `${updatedItem.completed ? 'completed' : 'reopened'}:${id}:${updatedItem.completedAt || updatedItem.updatedAt}` },
            new Date(updatedItem.updatedAt).getTime()
          );
        }
        const changes = {};
        for (const key of ['title', 'date', 'time', 'category']) {
          if (original?.[key] !== updatedItem[key]) {
            changes[key] = { from: original?.[key] ?? null, to: updatedItem[key] };
          }
        }
        if (Object.keys(changes).length) {
          const changeKey = JSON.stringify(changes);
          this.recordHistoryEvent(
            'edited',
            updatedItem,
            {
              changes,
              dedupeKey: `edited:${id}:${updatedItem.updatedAt}:${changeKey}`
            },
            new Date(updatedItem.updatedAt).getTime()
          );
        }
      }
      return updatedItem;
    },

    markReminderNotified(id, timestampISO = new Date().toISOString()) {
      return this.updateReminder(id, { notifiedAt: timestampISO });
    },

    clearCompletedReminders() {
      const reminders = this.getReminders();
      const activeOnly = reminders.filter((r) => !r.completed);
      writeJSON(STORAGE_KEYS.REMINDERS, activeOnly);
      const removed = reminders.filter((reminder) => reminder.completed);
      for (const reminder of removed) {
        const occurredAt = Date.now();
        this.recordHistoryEvent('deleted', reminder, {
          reason: 'cleared_completed',
          dedupeKey: `deleted:${reminder.id}:${occurredAt}`
        }, occurredAt);
      }
      return reminders.length - activeOnly.length;
    },

    deleteReminder(id) {
      const reminders = this.getReminders();
      const deleted = reminders.find((r) => r.id === id) || null;
      const next = reminders.filter((r) => r.id !== id);
      writeJSON(STORAGE_KEYS.REMINDERS, next);
      if (deleted) {
        const occurredAt = Date.now();
        this.recordHistoryEvent('deleted', deleted, {
          dedupeKey: `deleted:${deleted.id}:${occurredAt}`
        }, occurredAt);
      }
      return deleted;
    },

    restoreReminder(reminder) {
      if (!reminder) return;
      const reminders = this.getReminders();
      if (!reminders.some((r) => r.id === reminder.id)) {
        const restored = {
          ...reminder,
          category: normalizeReminderCategory(reminder.category, reminder.title)
        };
        writeJSON(STORAGE_KEYS.REMINDERS, [restored, ...reminders]);
        this.recordHistoryEvent('restored', restored, {
          dedupeKey: `restored:${reminder.id}:${Date.now()}`
        });
      }
    }
  };
}

export const store = createStore();
