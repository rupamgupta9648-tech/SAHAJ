/**
 * Persistent local storage store for SAHAJ.
 * Note: Reminders start completely empty (no fake reminders as real user data).
 */

const STORAGE_KEYS = {
  LANG: 'sahaj_language',
  ONBOARDED: 'sahaj_onboarded',
  REMINDERS: 'sahaj_reminders',
  SENT_LOG: 'sahaj_simulated_messages'
};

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

    addReminder({ title, date, time }) {
      const reminders = this.getReminders();
      const item = {
        id: `rem_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        title: String(title || '').trim(),
        date: date || new Date().toISOString().slice(0, 10),
        time: time || '09:00',
        completed: false,
        createdAt: new Date().toISOString()
      };
      const updated = [item, ...reminders];
      writeJSON(STORAGE_KEYS.REMINDERS, updated);
      return item;
    },

    updateReminder(id, patch) {
      const reminders = this.getReminders();
      let updatedItem = null;
      const next = reminders.map((item) => {
        if (item.id !== id) return item;
        updatedItem = { ...item, ...patch };
        return updatedItem;
      });
      writeJSON(STORAGE_KEYS.REMINDERS, next);
      return updatedItem;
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
