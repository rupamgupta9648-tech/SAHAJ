import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getSpeechRecognitionErrorType,
  SpeechPlayer,
  VoiceRecognizer
} from '../js/speech.js';
import { recognizeIntent } from '../js/intentParser.js';
import { ConversationManager } from '../js/conversationManager.js';
import {
  createReminderFromDraft,
  updateReminderFromIntent
} from '../js/reminderOperations.js';
import { createStore, validateReminderInput } from '../js/store.js';
import { composeOperationResponse, presentAssistantResponse } from '../js/responseComposer.js';

class MockRecognition {
  constructor() {
    MockRecognition.instances.push(this);
  }

  start() {}
  stop() {}
  abort() {}
}
MockRecognition.instances = [];

class MockUtterance {
  constructor(text) {
    this.text = text;
  }
}

function installSpeechMocks() {
  const previousWindow = globalThis.window;
  const previousUtterance = globalThis.SpeechSynthesisUtterance;
  const spoken = [];
  globalThis.window = {
    SpeechRecognition: MockRecognition,
    speechSynthesis: {
      getVoices: () => [],
      speak: (utterance) => spoken.push(utterance),
      cancel() {},
      pause() {},
      resume() {}
    }
  };
  globalThis.SpeechSynthesisUtterance = MockUtterance;
  MockRecognition.instances = [];
  return {
    spoken,
    restore() {
      if (previousWindow === undefined) delete globalThis.window;
      else globalThis.window = previousWindow;
      if (previousUtterance === undefined) delete globalThis.SpeechSynthesisUtterance;
      else globalThis.SpeechSynthesisUtterance = previousUtterance;
    }
  };
}

function emitFinal(recognition, text) {
  const result = [{ transcript: text }];
  result.isFinal = true;
  recognition.onresult({ resultIndex: 0, results: [result] });
  recognition.onend();
  recognition.onend();
}

function aiResult(intent, action, values = {}) {
  return {
    intent,
    action,
    taskDescription: values.taskDescription || '',
    title: values.title || '',
    date: values.date || null,
    time: values.time || null,
    reminderId: null,
    confidence: 0.98,
    missingInformation: [],
    recipient: '',
    message: '',
    text: '',
    targetLang: null,
    reply: ''
  };
}

test('voice recognition errors are categorized for localized permission and fallback handling', () => {
  assert.equal(getSpeechRecognitionErrorType('not-allowed'), 'permission');
  assert.equal(getSpeechRecognitionErrorType('service-not-allowed'), 'permission');
  assert.equal(getSpeechRecognitionErrorType('audio-capture'), 'microphone');
  assert.equal(getSpeechRecognitionErrorType('network'), 'network');
  assert.equal(getSpeechRecognitionErrorType('no-speech'), 'no-speech');
  assert.equal(getSpeechRecognitionErrorType('language-not-supported'), 'unsupported');

  const mocks = installSpeechMocks();
  try {
    const recognizer = new VoiceRecognizer();
    let error = '';
    recognizer.start({ onError: (code) => { error = code; } });
    MockRecognition.instances[0].onerror({ error: 'not-allowed' });
    assert.equal(error, 'not-allowed');
    assert.equal(recognizer.active, false);
  } finally {
    mocks.restore();
  }
});

test('spoken command and follow-up flow through AI, local actions, and existing speech synthesis exactly once', async () => {
  const mocks = installSpeechMocks();
  try {
    const now = new Date(2026, 10, 30, 10, 0);
    const store = createStore({
      values: new Map(),
      getItem(key) { return this.values.get(key) || null; },
      setItem(key, value) { this.values.set(key, String(value)); },
      removeItem(key) { this.values.delete(key); }
    });
    const conversation = new ConversationManager();
    const recognizer = new VoiceRecognizer();
    const player = new SpeechPlayer();
    const requests = [];
    const fetchImpl = async (_url, request) => {
      const body = JSON.parse(request.body);
      requests.push(body);
      const result = body.text.startsWith('Remind me')
        ? aiResult('create_reminder', 'create', {
          taskDescription: 'Call Rahul',
          title: 'Call Rahul',
          date: '2026-12-01',
          time: '17:00'
        })
        : aiResult('set_date_time', 'set_date_time', { time: '18:00' });
      return { ok: true, json: async () => result };
    };

    const processRecognizedText = async (text) => {
      const parsed = await recognizeIntent(text, 'en', now, {
        conversationManager: conversation,
        reminders: store.getReminders(),
        fetchImpl
      });
      let response;
      if (parsed.intent === 'create_reminder') {
        const result = createReminderFromDraft({
          store,
          draft: { title: parsed.taskDescription, date: parsed.date, time: parsed.time },
          language: 'en',
          validate: (draft, ignoreId) => validateReminderInput(draft, {
            existingReminders: store.getReminders(),
            ignoreId,
            now
          })
        });
        assert.equal(result.ok, true);
        conversation.rememberReminderAction('create', result.reminder);
        response = composeOperationResponse({
          operation: 'create',
          confirmed: true,
          language: 'en',
          title: result.reminder.title
        });
      } else {
        const target = store.getReminders().find((item) => item.id === parsed.reminderId);
        const result = updateReminderFromIntent({
          store,
          target,
          patch: { date: parsed.date, time: parsed.time },
          validate: (draft, ignoreId) => validateReminderInput(draft, {
            existingReminders: store.getReminders(),
            ignoreId,
            now
          })
        });
        assert.equal(result.ok, true);
        conversation.rememberReminderAction('update', result.reminder);
        response = composeOperationResponse({
          operation: 'update',
          confirmed: true,
          language: 'en',
          title: result.reminder.title,
          change: '6:00 PM'
        });
      }

      presentAssistantResponse(response, {
        language: 'en',
        speak: (reply, { lang }) => player.speak(reply, { lang })
      });
      return parsed;
    };

    let completion;
    recognizer.start({
      lang: 'en',
      onFinal: (text) => { completion = processRecognizedText(text); }
    });
    emitFinal(MockRecognition.instances[0], 'Remind me to call Rahul tomorrow at 5 PM');
    const created = await completion;
    assert.equal(created.intent, 'create_reminder');
    assert.equal(store.getReminders().length, 1);
    assert.equal(store.getReminders()[0].title, 'Call Rahul');
    assert.equal(mocks.spoken[0].text, 'Reminder set: Call Rahul.');
    assert.equal(requests.length, 1);

    recognizer.start({
      lang: 'en',
      onFinal: (text) => { completion = processRecognizedText(text); }
    });
    emitFinal(MockRecognition.instances[1], 'Change it to 6 PM');
    const updated = await completion;
    assert.equal(updated.intent, 'set_date_time');
    assert.equal(updated.reminderId, store.getReminders()[0].id);
    assert.equal(store.getReminders()[0].time, '18:00');
    assert.equal(mocks.spoken[1].text, 'Updated Call Rahul: 6:00 PM.');
    assert.equal(requests.length, 2);
  } finally {
    mocks.restore();
  }
});

test('speech recognizer reports no browser support without throwing', () => {
  const previousWindow = globalThis.window;
  try {
    delete globalThis.window;
    const recognizer = new VoiceRecognizer();
    let error = '';
    assert.equal(recognizer.start({ onError: (code) => { error = code; } }), false);
    assert.equal(error, 'unsupported');
  } finally {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
  }
});

test('speech player applies saved speech speed, pitch, and voice options', () => {
  const mocks = installSpeechMocks();
  try {
    const preferredVoice = { voiceURI: 'preferred-device-voice', lang: 'en-IN' };
    globalThis.window.speechSynthesis.getVoices = () => [preferredVoice];
    const player = new SpeechPlayer();
    assert.equal(player.speak('A test phrase.', {
      lang: 'en',
      rate: 1.15,
      pitch: 1.2,
      voiceURI: 'preferred-device-voice'
    }), true);
    assert.equal(mocks.spoken.length, 1);
    assert.equal(mocks.spoken[0].rate, 1.15);
    assert.equal(mocks.spoken[0].pitch, 1.2);
    assert.equal(mocks.spoken[0].voice, preferredVoice);
  } finally {
    mocks.restore();
  }
});
