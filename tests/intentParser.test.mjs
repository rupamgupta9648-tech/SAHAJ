import test from 'node:test';
import assert from 'node:assert/strict';
import { parseVoiceCommand } from '../js/intentParser.js';
import { createStore } from '../js/store.js';
import { splitTextIntoChunks } from '../js/speech.js';
import { renderWelcomeScreen } from '../js/screens/welcome.js';
import { renderLanguageScreen } from '../js/screens/language.js';
import { renderHomeScreen } from '../js/screens/home.js';
import { renderVoiceScreen } from '../js/screens/voice.js';
import { renderMessageReviewScreen } from '../js/screens/messageReview.js';
import { renderRemindersScreen, renderReminderModal } from '../js/screens/reminders.js';
import { renderReadAloudScreen } from '../js/screens/readAloud.js';
import { renderHelpScreen } from '../js/screens/help.js';

const FIXED_NOW = new Date(2026, 10, 28, 10, 30, 0); // 2026-11-28 10:30 AM

test('parses Hindi voice message command accurately', () => {
  const res = parseVoiceCommand('मेरी बेटी को मैसेज भेजो कि मैं शाम को घर आ जाऊंगी।', 'en', FIXED_NOW);
  assert.equal(res.intent, 'prepare_message');
  assert.equal(res.recipient, 'Daughter');
  assert.equal(res.message, 'मैं शाम को घर आ जाऊंगी।');
});

test('parses Hinglish voice message command accurately', () => {
  const res = parseVoiceCommand('Meri beti ko message bhejo ki main shaam ko ghar aa jaungi', 'hinglish', FIXED_NOW);
  assert.equal(res.intent, 'prepare_message');
  assert.equal(res.recipient, 'Daughter (Beti)');
  assert.equal(res.message, 'main shaam ko ghar aa jaungi');
});

test('parses English voice message command accurately', () => {
  const res = parseVoiceCommand('Send a message to my daughter that I will be home in the evening', 'en', FIXED_NOW);
  assert.equal(res.intent, 'prepare_message');
  assert.equal(res.recipient, 'Daughter');
  assert.equal(res.message, 'I will be home in the evening');
});

test('parses English reminder with time and date', () => {
  const res = parseVoiceCommand('Remind me to take medicine at 8 PM today.', 'en', FIXED_NOW);
  assert.equal(res.intent, 'create_reminder');
  assert.equal(res.title, 'Take medicine');
  assert.equal(res.date, '2026-11-28');
  assert.equal(res.time, '20:00');
});

test('parses Hindi reminder with night time and today', () => {
  const res = parseVoiceCommand('आज रात 8 बजे दवाई लेने की याद दिलाना।', 'hi', FIXED_NOW);
  assert.equal(res.intent, 'create_reminder');
  assert.equal(res.title, 'दवाई लेने');
  assert.equal(res.date, '2026-11-28');
  assert.equal(res.time, '20:00');
});

test('parses Hinglish reminder with tomorrow date and morning time', () => {
  const res = parseVoiceCommand('Kal subah 7 baje walk ka reminder lagao', 'hinglish', FIXED_NOW);
  assert.equal(res.intent, 'create_reminder');
  assert.equal(res.title, 'Walk');
  assert.equal(res.date, '2026-11-29');
  assert.equal(res.time, '07:00');
});

test('parses read aloud, language switch, help, and time queries', () => {
  assert.equal(parseVoiceCommand('Read text aloud', 'en', FIXED_NOW).intent, 'read_aloud');
  assert.equal(parseVoiceCommand('कुछ पढ़कर सुनाओ', 'hi', FIXED_NOW).intent, 'read_aloud');

  const langCmd = parseVoiceCommand('Switch to Hindi', 'en', FIXED_NOW);
  assert.equal(langCmd.intent, 'change_language');
  assert.equal(langCmd.targetLang, 'hi');

  assert.equal(parseVoiceCommand('Help', 'en', FIXED_NOW).intent, 'open_help');
  assert.equal(parseVoiceCommand('What time is it?', 'en', FIXED_NOW).intent, 'answer');
});

test('store starts with zero fake reminders and supports full CRUD + undo', () => {
  const mem = new Map();
  const s = createStore({
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k)
  });

  assert.deepEqual(s.getReminders(), []);

  const added = s.addReminder({ title: 'Take Medicine', date: '2026-11-28', time: '20:00' });
  assert.equal(s.getReminders().length, 1);
  assert.equal(added.completed, false);

  s.updateReminder(added.id, { completed: true });
  assert.equal(s.getReminders()[0].completed, true);

  const deleted = s.deleteReminder(added.id);
  assert.equal(s.getReminders().length, 0);

  s.restoreReminder(deleted);
  assert.equal(s.getReminders().length, 1);
});

test('all 8 screens render clean HTML across en, hi, and hinglish without errors', () => {
  const noop = () => {};
  for (const lang of ['en', 'hi', 'hinglish']) {
    assert.ok(renderWelcomeScreen({ lang, onGetStarted: noop }).html.includes('SAHAJ'));
    assert.ok(renderLanguageScreen({ selectedLang: lang, onSelect: noop, onContinue: noop, onBack: noop }).html.includes('radiogroup'));
    const home = renderHomeScreen({ lang, onStartVoice: noop }).html;
    assert.ok(home.includes('home-mic-btn'));
    assert.ok(renderVoiceScreen({
      lang, micState: 'idle', transcript: '', statusText: '',
      errorNotice: '', assistantReply: '', createdReminder: null, showFallback: true,
      onBack: noop, onMicTap: noop, onStopListening: noop, onCancel: noop,
      onRetry: noop, onSubmitText: noop, onToggleFallback: noop,
      onOpenReminders: noop, onOpenReadAloud: noop
    }).html.includes('voice-retry-btn'));
    assert.ok(renderVoiceScreen({
      lang, micState: 'listening', transcript: '', statusText: 'Listening',
      errorNotice: '', assistantReply: '', createdReminder: null, showFallback: true,
      onBack: noop, onMicTap: noop, onStopListening: noop, onCancel: noop,
      onRetry: noop, onSubmitText: noop, onToggleFallback: noop,
      onOpenReminders: noop, onOpenReadAloud: noop
    }).html.includes('voice-mic-btn'));
    assert.ok(renderMessageReviewScreen({
      lang, draft: { recipient: 'Daughter', message: 'Hello' },
      isEditing: false, isSent: false, onBack: noop, onSendConfirm: noop,
      onToggleEdit: noop, onSaveEdit: noop, onListen: noop, onCancel: noop, onBackHome: noop
    }).html.includes('yes-send-btn'));
    assert.ok(renderRemindersScreen({
      lang, reminders: [], onAddClick: noop, onSpeakReminder: noop,
      onToggleComplete: noop, onEditReminder: noop, onDeleteReminder: noop
    }).html.includes('add-reminder-btn'));
    assert.ok(renderReminderModal({
      lang, initialReminder: null, onSave: noop, onClose: noop, onSpeakInstead: noop
    }).html.includes('reminder-form'));
    assert.ok(renderReadAloudScreen({
      lang, text: '', ttsState: 'idle', errorNotice: 'Test error', voices: [], selectedVoiceURI: '', rate: 1,
      onBack: noop, onTextChange: noop, onClearText: noop, onLoadSample: noop,
      onVoiceChange: noop, onRateChange: noop, onPlay: noop, onPause: noop,
      onResume: noop, onStop: noop
    }).html.includes('Test error'));
    assert.ok(renderHelpScreen({
      lang, selectedTopicId: null, isReadingTopic: false,
      onSelectTopic: noop, onBackTopic: noop, onHearTopic: noop,
      onStopReading: noop, onOpenFeature: noop, onReplayWelcome: noop
    }).html.includes('help-option-btn'));
  }
});

test('splitTextIntoChunks splits long multilingual text cleanly at sentence and word boundaries', () => {
  assert.deepEqual(splitTextIntoChunks('   '), []);
  assert.deepEqual(splitTextIntoChunks('Short sentence.', 50), ['Short sentence.']);

  const longText =
    'पहला वाक्य यहाँ पूरा होता है। दूसरा वाक्य भी काफी लंबा है और इसे सही तरीके से अलग होना चाहिए। ' +
    'This third English sentence ensures mixed-language text splits safely without losing words.';
  const chunks = splitTextIntoChunks(longText, 80);
  assert.ok(chunks.length >= 3);
  for (const chunk of chunks) {
    assert.ok(chunk.length <= 80);
  }
  assert.equal(chunks.join(' '), longText);
});
