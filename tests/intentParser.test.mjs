import test from 'node:test';
import assert from 'node:assert/strict';
import { parseReminderClarification, parseVoiceCommand } from '../js/intentParser.js';
import {
  createStore,
  findDueReminders,
  getReminderStatus,
  isDuplicateReminder,
  isPastDateTime,
  validateReminderInput
} from '../js/store.js';
import { splitTextIntoChunks } from '../js/speech.js';
import { getReminderValidationMessage } from '../js/utils.js';
import { renderWelcomeScreen } from '../js/screens/welcome.js';
import { renderLanguageScreen } from '../js/screens/language.js';
import { renderHomeScreen } from '../js/screens/home.js';
import { renderVoiceScreen } from '../js/screens/voice.js';
import { renderMessageReviewScreen } from '../js/screens/messageReview.js';
import { renderReminderReviewScreen } from '../js/screens/reminderReview.js';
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

test('detects missing reminder fields and merges voice clarifications across EN, HI, and Hinglish', () => {
  const initial = parseVoiceCommand('Remind me to take medicine', 'en', FIXED_NOW);
  assert.equal(initial.intent, 'create_reminder');
  assert.equal(initial.title, 'Take medicine');
  assert.equal(initial.needsClarification, true);
  assert.deepEqual(initial.missingFields, ['date', 'time']);

  const step1 = parseReminderClarification('Tomorrow', initial, 'en', FIXED_NOW);
  assert.equal(step1.title, 'Take medicine');
  assert.equal(step1.date, '2026-11-29');
  assert.deepEqual(step1.missingFields, ['time']);
  assert.equal(step1.needsClarification, true);

  const step2 = parseReminderClarification('8 PM', step1, 'en', FIXED_NOW);
  assert.equal(step2.title, 'Take medicine');
  assert.equal(step2.date, '2026-11-29');
  assert.equal(step2.time, '20:00');
  assert.deepEqual(step2.missingFields, []);
  assert.equal(step2.needsClarification, false);

  // Uses periodHint ("shaam") when clarifying with bare hour
  const eveningInit = parseVoiceCommand('Shaam ko dawai lene ka reminder lagao', 'hinglish', FIXED_NOW);
  assert.equal(eveningInit.periodHint, 'evening');
  assert.equal(eveningInit.needsClarification, true);
  const eveningMerged = parseReminderClarification('Kal 8', eveningInit, 'hinglish', FIXED_NOW);
  assert.equal(eveningMerged.date, '2026-11-29');
  assert.equal(eveningMerged.time, '20:00');
  assert.equal(eveningMerged.needsClarification, false);

  // Missing title clarified in Hindi
  const noTitle = parseVoiceCommand('कल सुबह 7 बजे याद दिलाना', 'hi', FIXED_NOW);
  assert.deepEqual(noTitle.missingFields, ['title']);
  const withTitle = parseReminderClarification('दवाई लेना', noTitle, 'hi', FIXED_NOW);
  assert.equal(withTitle.title, 'दवाई लेना');
  assert.equal(withTitle.date, '2026-11-29');
  assert.equal(withTitle.time, '07:00');
  assert.equal(withTitle.needsClarification, false);
});

test('rejects invalid times, invalid dates, past datetimes, and duplicate reminders', () => {
  const invalidTimeCmd = parseVoiceCommand('Remind me to walk at 15 pm today', 'en', FIXED_NOW);
  assert.equal(invalidTimeCmd.invalidTime, true);
  assert.equal(invalidTimeCmd.needsClarification, true);

  const invalidDateCmd = parseVoiceCommand('Remind me to walk on 2026-02-30 at 8 PM', 'en', FIXED_NOW);
  assert.equal(invalidDateCmd.invalidDate, true);
  assert.equal(invalidDateCmd.needsClarification, true);

  assert.equal(isPastDateTime('2026-11-28', '09:00', FIXED_NOW), true);
  assert.equal(isPastDateTime('2026-11-28', '10:30', FIXED_NOW), false);
  assert.equal(isPastDateTime('2026-11-27', '22:00', FIXED_NOW), true);

  const existing = [
    { id: 'rem_1', title: 'Take Medicine', date: '2026-11-28', time: '20:00', completed: false }
  ];

  assert.equal(
    validateReminderInput({ title: '   ', date: '2026-11-28', time: '20:00' }, { now: FIXED_NOW }).errorCode,
    'missing_title'
  );
  assert.equal(
    validateReminderInput({ title: 'Walk', date: '2026-02-30', time: '20:00' }, { now: FIXED_NOW }).errorCode,
    'invalid_date'
  );
  assert.equal(
    validateReminderInput({ title: 'Walk', date: '2026-11-28', time: '25:00' }, { now: FIXED_NOW }).errorCode,
    'invalid_time'
  );
  assert.equal(
    validateReminderInput({ title: 'Walk', date: '2026-11-28', time: '09:00' }, { now: FIXED_NOW }).errorCode,
    'past_datetime'
  );
  assert.equal(
    isDuplicateReminder(existing, { title: '  take   medicine ', date: '2026-11-28', time: '20:00' }),
    true
  );
  assert.equal(
    validateReminderInput(
      { title: 'take medicine', date: '2026-11-28', time: '20:00' },
      { existingReminders: existing, now: FIXED_NOW }
    ).errorCode,
    'duplicate'
  );
  // Editing the same reminder ID does not trigger duplicate
  assert.equal(
    validateReminderInput(
      { title: 'Take Medicine', date: '2026-11-28', time: '20:00' },
      { existingReminders: existing, ignoreId: 'rem_1', now: FIXED_NOW }
    ).valid,
    true
  );
});

test('computes reminder statuses and finds due un-notified alerts without duplicates', () => {
  const upcoming = { id: 'r1', title: 'Walk', date: '2026-11-28', time: '20:00', completed: false, notifiedAt: null };
  const overdue = { id: 'r2', title: 'Medicine', date: '2026-11-28', time: '09:00', completed: false, notifiedAt: null };
  const completed = { id: 'r3', title: 'Call', date: '2026-11-28', time: '08:00', completed: true, notifiedAt: null };
  const alreadyNotified = { id: 'r4', title: 'Water', date: '2026-11-28', time: '10:00', completed: false, notifiedAt: '2026-11-28T04:30:00.000Z' };

  assert.equal(getReminderStatus(upcoming, FIXED_NOW), 'upcoming');
  assert.equal(getReminderStatus(overdue, FIXED_NOW), 'overdue');
  assert.equal(getReminderStatus(completed, FIXED_NOW), 'completed');

  const due = findDueReminders([upcoming, overdue, completed, alreadyNotified], FIXED_NOW);
  assert.deepEqual(due.map((r) => r.id), ['r2']);
});

test('renders reminder review screen and validation messages across all 3 languages', () => {
  const noop = () => {};
  for (const lang of ['en', 'hi', 'hinglish']) {
    const html = renderReminderReviewScreen({
      lang,
      draft: { title: 'Take Medicine', date: '2026-11-28', time: '20:00' },
      isEditing: false,
      isSaved: false,
      validationError: '',
      onBack: noop,
      onConfirmSave: noop,
      onToggleEdit: noop,
      onSaveEdit: noop,
      onListen: noop,
      onCancel: noop,
      onViewReminders: noop,
      onBackHome: noop
    }).html;
    assert.ok(html.includes('yes-save-reminder-btn'));
    assert.ok(html.includes('edit-reminder-draft-btn'));
    assert.ok(html.includes('cancel-reminder-draft-btn'));
    assert.ok(getReminderValidationMessage(lang, 'past_datetime').length > 0);
    assert.ok(getReminderValidationMessage(lang, 'duplicate').length > 0);
  }
});
