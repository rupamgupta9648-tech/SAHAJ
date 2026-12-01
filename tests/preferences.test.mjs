import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_PREFERENCES, normalizePreferences } from '../js/preferences.js';
import { createStore } from '../js/store.js';
import { formatCalendarDate, formatTime } from '../js/utils.js';
import { renderPreferencesScreen } from '../js/screens/preferences.js';
import { personalizeResponse } from '../js/responseComposer.js';

function createMemoryStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: (key) => values.delete(key)
  };
}

test('preferences provide sensible defaults and normalize invalid values', () => {
  assert.deepEqual(normalizePreferences(), { ...DEFAULT_PREFERENCES });
  assert.deepEqual(normalizePreferences({
    language: 'xx',
    responseStyle: 'invented',
    speechRate: 9,
    speechPitch: 'invalid',
    timeFormat: 'clock',
    dateFormat: 'arbitrary',
    reminderNotifications: 'false',
    spokenReminderAlerts: false,
    extra: 'ignored'
  }), {
    ...DEFAULT_PREFERENCES,
    speechRate: 1.2,
    spokenReminderAlerts: false
  });
  assert.equal(normalizePreferences({ speechRate: -1 }).speechRate, 0.7);
});

test('preferences persist across store instances, synchronize language, and reset', () => {
  const storage = createMemoryStorage();
  const store = createStore(storage);
  const updated = store.updatePreferences({
    language: 'hi',
    responseStyle: 'friendly',
    voiceURI: 'local-device-voice',
    speechRate: 1.15,
    speechPitch: 1.2,
    timeFormat: '24h',
    dateFormat: 'DMY',
    reminderNotifications: false,
    spokenReminderAlerts: false
  });
  assert.equal(updated.language, 'hi');
  assert.equal(store.getLanguage(), 'hi');
  assert.deepEqual(createStore(storage).getPreferences(), updated);

  store.setLanguage('hinglish');
  assert.equal(store.getPreferences().language, 'hinglish');
  assert.equal(createStore(storage).getLanguage(), 'hinglish');

  store.updatePreferences({ personalizationEnabled: true });
  assert.deepEqual(store.resetPreferences(), { ...DEFAULT_PREFERENCES });
  assert.deepEqual(createStore(storage).getPreferences(), { ...DEFAULT_PREFERENCES });
});

test('preference reset reports failed persistence instead of claiming success', () => {
  const values = new Map();
  let failPreferenceWrites = false;
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem(key, value) {
      if (failPreferenceWrites && key === 'sahaj_preferences') throw new Error('Storage unavailable');
      values.set(key, String(value));
    },
    removeItem: (key) => values.delete(key)
  };
  const store = createStore(storage);
  store.updatePreferences({ personalizationEnabled: true });
  failPreferenceWrites = true;

  assert.equal(store.resetPreferences(), null);
  assert.equal(store.getPreferences().personalizationEnabled, true);
});

test('preference updates report failed persistence and preserve the previous saved values', () => {
  const values = new Map([
    ['sahaj_language', 'en'],
    ['sahaj_preferences', JSON.stringify({ ...DEFAULT_PREFERENCES, language: 'en' })]
  ]);
  let failLanguageWrite = false;
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem(key, value) {
      if (failLanguageWrite && key === 'sahaj_language') throw new Error('Storage unavailable');
      values.set(key, String(value));
    },
    removeItem: (key) => values.delete(key)
  };
  const store = createStore(storage);
  failLanguageWrite = true;

  assert.equal(store.updatePreferences({ language: 'hi', responseStyle: 'friendly' }), null);
  assert.deepEqual(store.getPreferences(), { ...DEFAULT_PREFERENCES });
  assert.equal(store.getLanguage(), 'en');
});

test('preferred date and time formats are reflected in displayed values', () => {
  assert.equal(formatTime('17:05', '12h'), '5:05 PM');
  assert.equal(formatTime('17:05', '24h'), '17:05');
  assert.equal(formatCalendarDate('2026-12-01', 'en', 'DMY'), '01/12/2026');
  assert.equal(formatCalendarDate('2026-12-01', 'en', 'MDY'), '12/01/2026');
  assert.equal(formatCalendarDate('2026-12-01', 'en', 'YMD'), '2026-12-01');
});

test('friendly response style only adds a follow-up to confirmed operations', () => {
  const confirmation = 'Reminder set: call Rahul, tomorrow, 5:00 PM.';
  assert.equal(personalizeResponse(confirmation), confirmation);
  assert.equal(
    personalizeResponse(confirmation, { language: 'en', responseStyle: 'friendly' }),
    `${confirmation} Let me know if you need anything else.`
  );
  assert.equal(
    personalizeResponse('Which reminder do you mean?', { language: 'hi', responseStyle: 'friendly' }),
    'Which reminder do you mean?'
  );
  assert.match(
    personalizeResponse('Call Rahul reminder: 6:00 PM update ho gaya.', {
      language: 'hinglish',
      responseStyle: 'friendly'
    }),
    /Aur kisi cheez mein help chahiye/
  );
});

test('preferences screen exposes settings controls and renders in all supported languages', () => {
  for (const lang of ['en', 'hi', 'hinglish']) {
    const screen = renderPreferencesScreen({
      lang,
      preferences: { ...DEFAULT_PREFERENCES },
      voices: [{ voiceURI: 'voice-one', name: 'Voice One', lang: 'en-IN' }],
      onSave() {},
      onReset() {},
      onBack() {}
    });
    assert.match(screen.html, /preferences-heading/);
    assert.match(screen.html, /preferences-language/);
    assert.match(screen.html, /preferences-response-style/);
    assert.match(screen.html, /preferences-personalization/);
    assert.match(screen.html, /preferences-voice/);
    assert.match(screen.html, /preferences-time-format/);
    assert.match(screen.html, /preferences-date-format/);
    assert.match(screen.html, /preferences-reminders/);
    assert.match(screen.html, /preferences-spoken-alerts/);
    assert.match(screen.html, /clear-conversation-btn/);
    assert.match(screen.html, /clear-reminder-history-btn/);
    assert.match(screen.html, /privacy-controls/);
    assert.match(screen.html, /voice-one/);
  }
});

test('privacy controls invoke their callbacks from the Settings screen', () => {
  const called = [];
  const screen = renderPreferencesScreen({
    lang: 'en',
    preferences: { ...DEFAULT_PREFERENCES },
    onSave() {},
    onReset() {},
    onBack() {},
    onClearConversation: () => called.push('conversation'),
    onClearReminderHistory: () => called.push('history')
  });
  const handlers = new Map();
  screen.mount({
    querySelector(selector) {
      return {
        addEventListener(event, handler) {
          if (event === 'click') handlers.set(selector, handler);
        }
      };
    }
  });

  handlers.get('#clear-conversation-btn')();
  handlers.get('#clear-reminder-history-btn')();
  assert.deepEqual(called, ['conversation', 'history']);
});
