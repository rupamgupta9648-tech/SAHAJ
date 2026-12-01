import test from 'node:test';
import assert from 'node:assert/strict';
import { parseReminderClarification, parseVoiceCommand, recognizeIntent } from '../js/intentParser.js';
import {
  buildReminderDashboard,
  createStore,
  findDueReminders,
  getReminderStatus,
  isDuplicateReminder,
  isPastDateTime,
  validateReminderInput
} from '../js/store.js';
import { splitTextIntoChunks } from '../js/speech.js';
import { getReminderValidationMessage } from '../js/utils.js';
import { normalizeAIIntent, requestAIIntent } from '../js/aiClient.js';
import { ConversationManager } from '../js/conversationManager.js';
import {
  createReminderFromDraft,
  deleteReminderFromIntent,
  findReminderMatches,
  updateReminderFromIntent
} from '../js/reminderOperations.js';
import { renderWelcomeScreen } from '../js/screens/welcome.js';
import { renderLanguageScreen } from '../js/screens/language.js';
import { renderHomeScreen } from '../js/screens/home.js';
import { renderVoiceScreen } from '../js/screens/voice.js';
import { renderMessageReviewScreen } from '../js/screens/messageReview.js';
import { renderReminderReviewScreen } from '../js/screens/reminderReview.js';
import { renderRemindersScreen, renderReminderModal } from '../js/screens/reminders.js';
import { renderReadAloudScreen } from '../js/screens/readAloud.js';
import { renderHelpScreen } from '../js/screens/help.js';
import { renderReminderHistoryScreen } from '../js/screens/reminderHistory.js';

const FIXED_NOW = new Date(2026, 10, 28, 10, 30, 0); // 2026-11-28 10:30 AM

test('conversation manager resolves follow-ups only against current reminder records', () => {
  let timestamp = 1000;
  const conversation = new ConversationManager({ ttlMs: 60_000, now: () => timestamp });
  const rahul = { id: 'r-rahul', title: 'Call Rahul', date: '2026-11-29', time: '17:00' };
  const dentist = { id: 'r-dentist', title: 'Dentist', date: '2026-11-29', time: '10:00' };

  conversation.rememberReminderAction('create', rahul);
  const changed = conversation.resolveFollowUp({
    text: 'Change it to 6 PM',
    parsed: { intent: 'set_date_time', time: '18:00', confidence: 0.96 },
    reminders: [rahul, dentist],
    now: FIXED_NOW
  });
  assert.equal(changed.reminderId, 'r-rahul');
  assert.equal(changed.taskDescription, 'Call Rahul');
  assert.equal(changed.time, '18:00');

  const noLongerExists = conversation.resolveReminder({
    reference: 'delete that reminder',
    reminders: [dentist]
  });
  assert.equal(noLongerExists.status, 'missing');
});

test('AI conversation summary contains only minimal flags and expires with short-term context', () => {
  let timestamp = 1000;
  const conversation = new ConversationManager({ ttlMs: 500, now: () => timestamp });
  const reminder = { id: 'private-id', title: 'Private task', date: '2026-11-29', time: '17:00' };
  conversation.rememberReminderAction('create', reminder);
  conversation.setPendingClarification({
    intent: 'edit_reminder',
    reminderId: reminder.id,
    missingInformation: ['time']
  });
  const aiContext = conversation.getAIContext({ reminders: [reminder], hasReminderDraft: true });
  assert.deepEqual(aiContext, {
    hasLastReminder: true,
    lastOperation: 'create',
    hasReminderDraft: true,
    hasPendingClarification: true
  });
  assert.equal(JSON.stringify(aiContext).includes('Private task'), false);
  assert.equal(JSON.stringify(aiContext).includes('private-id'), false);
  timestamp += 501;
  assert.deepEqual(conversation.getAIContext({ reminders: [reminder] }), {
    hasLastReminder: false,
    lastOperation: null,
    hasReminderDraft: false,
    hasPendingClarification: false
  });
});

test('conversation manager reports ambiguous reminder references instead of guessing', () => {
  const conversation = new ConversationManager();
  const reminders = [
    { id: 'r1', title: 'Call Rahul', date: '2026-11-29', time: '17:00' },
    { id: 'r2', title: 'Call Rahul', date: '2026-11-30', time: '18:00' }
  ];
  const result = conversation.resolveReminder({
    taskDescription: 'Call Rahul',
    reminders
  });
  assert.equal(result.status, 'ambiguous');
  assert.equal(result.reminder, null);
  assert.equal(result.candidates.length, 2);
});

test('conversation manager expires old references and pending clarifications', () => {
  let timestamp = 1000;
  const conversation = new ConversationManager({ ttlMs: 500, now: () => timestamp });
  const reminder = { id: 'r1', title: 'Walk', date: '2026-11-29', time: '08:00' };
  conversation.rememberReminderAction('create', reminder);
  conversation.setPendingClarification({
    intent: 'edit_reminder',
    reminderId: reminder.id,
    taskDescription: reminder.title,
    missingInformation: ['time']
  });

  timestamp += 501;
  assert.equal(conversation.getLastReminder([reminder]), null);
  assert.equal(conversation.pendingClarification, null);
  assert.equal(
    conversation.resolveReminder({ reference: 'change it', reminders: [reminder] }).status,
    'missing'
  );
});

test('conversation manager clear removes short-term references and pending clarification', () => {
  const conversation = new ConversationManager();
  const reminder = { id: 'r1', title: 'Call Rahul', date: '2026-11-29', time: '17:00' };
  conversation.rememberReminderAction('create', reminder);
  conversation.setPendingClarification({
    intent: 'edit_reminder',
    reminderId: reminder.id,
    missingInformation: ['time']
  });

  conversation.clear();

  assert.equal(conversation.events.length, 0);
  assert.equal(conversation.pendingClarification, null);
  assert.equal(conversation.getLastReminder([reminder]), null);
  assert.equal(conversation.resolveReminder({ reference: 'change it', reminders: [reminder] }).status, 'missing');
});

test('conversation manager supports correction clarifications and "what else" list context', () => {
  const conversation = new ConversationManager();
  const rahul = { id: 'r-rahul', title: 'Call Rahul', date: '2026-11-29', time: '17:00' };
  const dentist = { id: 'r-dentist', title: 'Dentist', date: '2026-11-29', time: '10:00' };
  conversation.rememberReminderAction('create', rahul);
  conversation.setPendingClarification({
    intent: 'edit_reminder',
    reminderId: rahul.id,
    taskDescription: rahul.title,
    missingInformation: ['date or time']
  });

  const corrected = conversation.resolveFollowUp({
    text: 'Actually 6 PM',
    parsed: { intent: 'general_conversation', confidence: 0.9 },
    reminders: [rahul, dentist],
    now: FIXED_NOW
  });
  assert.equal(corrected.intent, 'edit_reminder');
  assert.equal(corrected.reminderId, rahul.id);
  assert.equal(corrected.time, '18:00');
  assert.equal(conversation.pendingClarification, null);

  conversation.setPendingClarification({
    intent: 'edit_reminder',
    reminderId: rahul.id,
    taskDescription: rahul.title,
    missingInformation: ['time']
  });
  const parsedCorrection = conversation.resolveFollowUp({
    text: 'Actually 7 PM',
    parsed: { intent: 'set_date_time', time: '19:00', confidence: 0.95 },
    reminders: [rahul, dentist],
    now: FIXED_NOW
  });
  assert.equal(parsedCorrection.reminderId, rahul.id);
  assert.equal(parsedCorrection.time, '19:00');
  assert.equal(conversation.pendingClarification, null);

  conversation.rememberReminderList([rahul], { date: rahul.date });
  const otherList = conversation.resolveFollowUp({
    text: 'What else do I have tomorrow?',
    parsed: { intent: 'list_reminders', date: '2026-11-29' },
    reminders: [rahul, dentist],
    now: FIXED_NOW
  });
  assert.deepEqual(otherList.excludeReminderIds, [rahul.id]);
});

test('recognizeIntent resolves multi-turn edits and relative reminder queries without AI', async () => {
  const conversation = new ConversationManager();
  const rahul = { id: 'r-rahul', title: 'Call Rahul', date: '2026-11-29', time: '17:00' };
  const dentist = { id: 'r-dentist', title: 'Dentist', date: '2026-11-29', time: '10:00' };
  const reminders = [rahul, dentist];
  conversation.rememberReminderAction('create', rahul);
  const noAI = async () => {
    throw new Error('test rule fallback');
  };

  const edit = await recognizeIntent('Change it to 6 PM', 'en', FIXED_NOW, {
    conversationManager: conversation,
    reminders,
    fetchImpl: noAI
  });
  assert.equal(edit.legacyIntent, 'update_reminder');
  assert.equal(edit.reminderId, rahul.id);
  assert.equal(edit.time, '18:00');
  assert.equal(edit.date, rahul.date);

  conversation.rememberReminderList([rahul], { date: rahul.date });
  const other = await recognizeIntent('What else do I have tomorrow?', 'en', FIXED_NOW, {
    conversationManager: conversation,
    reminders,
    fetchImpl: noAI
  });
  assert.equal(other.legacyIntent, 'query_reminders');
  assert.equal(other.date, '2026-11-29');
  assert.deepEqual(other.excludeReminderIds, [rahul.id]);
});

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

test('recognizes conversational reminder update, delete, and query commands', () => {
  assert.equal(parseVoiceCommand('Change that reminder to 6 PM', 'en', FIXED_NOW).intent, 'update_reminder');
  assert.equal(parseVoiceCommand('Delete the reminder I just created', 'en', FIXED_NOW).intent, 'delete_reminder');
  assert.equal(parseVoiceCommand('What reminders do I have tomorrow?', 'en', FIXED_NOW).intent, 'query_reminders');
});

test('rule-based structured recognition covers every requested intent', async () => {
  const cases = [
    ['Remind me to call Rahul tomorrow at 5 PM', 'create_reminder', 'create'],
    ['Edit the reminder for dentist', 'edit_reminder', 'edit'],
    ['Delete reminder walk', 'delete_reminder', 'delete'],
    ['Find reminders for walk', 'search_reminders', 'search'],
    ['List my reminders', 'list_reminders', 'list'],
    ['Set reminder for walk to tomorrow at 5 PM', 'set_date_time', 'set_date_time'],
    ['Cancel that', 'cancel_operation', 'cancel'],
    ['Hello there', 'general_conversation', 'conversation'],
    ['Turn on the moon', 'unknown', 'unknown']
  ];

  for (const [command, intent, action] of cases) {
    const result = await recognizeIntent(command, 'en', FIXED_NOW, {
      fetchImpl: async () => {
        throw new Error('AI unavailable; verify the rule fallback');
      }
    });
    assert.equal(result.intent, intent, command);
    assert.equal(result.action, action, command);
    assert.equal(typeof result.taskDescription, 'string', command);
    assert.equal(typeof result.confidence, 'number', command);
    assert.ok(Array.isArray(result.missingInformation), command);
  }
});

test('AI structured recognition handles informal input and preserves all result fields', async () => {
  const response = {
    intent: 'create_reminder',
    action: 'create',
    taskDescription: 'call Rahul',
    title: 'Call Rahul',
    date: '2026-11-29',
    time: '17:00',
    reminderId: null,
    confidence: 0.97,
    missingInformation: [],
    recipient: '',
    message: '',
    text: '',
    targetLang: null,
    reply: ''
  };
  let sent;
  const result = await recognizeIntent('Remind me to cal Rahul tmrw at 5', 'en', FIXED_NOW, {
    fetchImpl: async (_url, request) => {
      sent = JSON.parse(request.body);
      return { ok: true, json: async () => response };
    }
  });

  assert.equal(result.intent, 'create_reminder');
  assert.equal(result.action, 'create');
  assert.equal(result.taskDescription, 'call Rahul');
  assert.equal(result.date, '2026-11-29');
  assert.equal(result.time, '17:00');
  assert.equal(result.confidence, 0.97);
  assert.deepEqual(result.missingInformation, []);
  assert.equal(sent.text, 'Remind me to cal Rahul tmrw at 5');
});

test('AI results normalize every supported intent and action', async () => {
  const cases = [
    ['create_reminder', 'create'],
    ['edit_reminder', 'edit'],
    ['delete_reminder', 'delete'],
    ['search_reminders', 'search'],
    ['list_reminders', 'list'],
    ['set_date_time', 'set_date_time'],
    ['cancel_operation', 'cancel'],
    ['general_conversation', 'conversation'],
    ['unknown', 'unknown']
  ];

  for (const [intent, action] of cases) {
    const result = await recognizeIntent('An informal spoken command', 'hinglish', FIXED_NOW, {
      fetchImpl: async () => ({
        ok: true,
        json: async () => ({
          intent,
          action,
          taskDescription: intent === 'create_reminder' ? 'call Rahul' : '',
          title: '',
          date: null,
          time: null,
          reminderId: null,
          confidence: 0.96,
          missingInformation: [],
          recipient: '',
          message: '',
          text: '',
          targetLang: null,
          reply: ''
        })
      })
    });
    assert.equal(result.intent, intent);
    assert.equal(result.action, action);
    assert.equal(result.confidence, 0.96);
    assert.ok(Object.hasOwn(result, 'legacyIntent'));
  }
});

test('uncertain AI destructive intent requests clarification and does not gain a target ID', async () => {
  let sentContext;
  const result = await recognizeIntent('Delete one of those reminders', 'en', FIXED_NOW, {
    lastReminderId: 'private-local-id',
    fetchImpl: async (_url, request) => {
      sentContext = JSON.parse(request.body).context;
      return ({
      ok: true,
      json: async () => ({
        intent: 'delete_reminder',
        action: 'delete',
        taskDescription: '',
        title: '',
        date: null,
        time: null,
        reminderId: null,
        confidence: 0.42,
        missingInformation: ['reminderId'],
        recipient: '',
        message: '',
        text: '',
        targetLang: null,
        reply: ''
      })
      });
    }
  });

  assert.equal(result.intent, 'delete_reminder');
  assert.equal(result.reminderId, null);
  assert.equal(result.needsClarification, true);
  assert.ok(result.missingInformation.includes('confirmation'));
  assert.equal(Object.hasOwn(sentContext, 'lastReminderId'), false);
});

test('AI receives only opted-in style and format preferences, never local reminder fields', async () => {
  const saved = {
    personalizationEnabled: true,
    responseStyle: 'friendly',
    timeFormat: '24h',
    dateFormat: 'DMY',
    language: 'hi',
    voiceURI: 'device-voice-private',
    speechRate: 1.15,
    reminderNotifications: false
  };
  let requestBody;
  await recognizeIntent('What do I have tomorrow?', 'hi', FIXED_NOW, {
    preferences: saved,
    reminders: [{ id: 'local-id', title: 'Private appointment', date: '2026-11-29', time: '10:00' }],
    fetchImpl: async (_url, request) => {
      requestBody = JSON.parse(request.body);
      return {
        ok: true,
        json: async () => ({
          intent: 'list_reminders',
          action: 'list',
          taskDescription: '',
          title: '',
          date: '2026-11-29',
          time: null,
          reminderId: null,
          confidence: 0.95,
          missingInformation: [],
          recipient: '',
          message: '',
          text: '',
          targetLang: null,
          reply: ''
        })
      };
    }
  });
  assert.deepEqual(requestBody.preferences, {
    responseStyle: 'friendly',
    timeFormat: '24h',
    dateFormat: 'DMY'
  });
  assert.equal(requestBody.language, 'hi');
  assert.equal(JSON.stringify(requestBody).includes('device-voice-private'), false);
  assert.equal(JSON.stringify(requestBody).includes('Private appointment'), false);
  assert.equal(JSON.stringify(requestBody).includes('local-id'), false);

  await recognizeIntent('Hello', 'hi', FIXED_NOW, {
    preferences: { ...saved, personalizationEnabled: false },
    fetchImpl: async (_url, request) => {
      requestBody = JSON.parse(request.body);
      return {
        ok: true,
        json: async () => ({
          intent: 'general_conversation',
          action: 'conversation',
          taskDescription: '',
          title: '',
          date: null,
          time: null,
          reminderId: null,
          confidence: 0.9,
          missingInformation: [],
          recipient: '',
          message: '',
          text: '',
          targetLang: null,
          reply: 'नमस्ते!'
        })
      };
    }
  });
  assert.deepEqual(requestBody.preferences, {});
});

test('normalizes AI intent responses and falls back on API failure', async () => {
  assert.equal(normalizeAIIntent({ intent: 'nonsense' }), null);
  assert.equal(normalizeAIIntent({ intent: 'update_reminder', time: '18:00' }).time, '18:00');

  let endpoint;
  const unavailable = await requestAIIntent({
    text: 'Change that reminder to 6 PM',
    fetchImpl: async (url) => {
      endpoint = url;
      throw new Error('network unavailable');
    }
  });
  assert.equal(endpoint, '/api/ai/chat');
  assert.equal(unavailable, null);

  const invalidResponse = await requestAIIntent({
    text: 'Delete the reminder I just created',
    fetchImpl: async () => ({ ok: true, json: async () => ({ intent: 'nonsense' }) })
  });
  assert.equal(invalidResponse, null);

  const aiResponse = await requestAIIntent({
    text: 'What reminders do I have tomorrow?',
    language: 'en',
    fetchImpl: async () => ({
      ok: true,
      json: async () => ({ intent: 'query_reminders', date: '2026-11-29' })
    })
  });
  assert.equal(aiResponse.intent, 'query_reminders');
  assert.equal(aiResponse.date, '2026-11-29');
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

test('all screens render clean HTML across en, hi, and hinglish without errors', () => {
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
    assert.ok(renderReminderHistoryScreen({
      lang,
      dashboard: buildReminderDashboard([], []),
      filters: { search: '', date: '', status: 'all', category: 'all', sort: 'newest' },
      onApplyFilters: noop,
      onResetFilters: noop,
      onBack: noop
    }).html.includes('history-heading'));
    assert.ok(renderReminderModal({
      lang, initialReminder: null, onSave: noop, onClose: noop, onSpeakInstead: noop
    }).html.includes('reminder-category-input'));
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

test('rule parser resolves next-week dates and natural period times', () => {
  const parsedNextMonday = parseVoiceCommand('Remind me to call Rahul next Monday at 5 in the evening', 'en', FIXED_NOW);
  assert.equal(parsedNextMonday.date, '2026-11-30');
  assert.equal(parsedNextMonday.time, '17:00');

  const parsedNextWeek = parseVoiceCommand('Remind me to take medicine next week at noon', 'en', FIXED_NOW);
  assert.equal(parsedNextWeek.date, null);
  assert.equal(parsedNextWeek.time, '12:00');
  assert.ok(parsedNextWeek.missingFields.includes('date'));

  const queriedNextWeek = parseVoiceCommand('What reminders do I have next week?', 'en', FIXED_NOW);
  assert.equal(queriedNextWeek.date, null);
  assert.equal(queriedNextWeek.dateNeedsClarification, true);
});

test('delete follow-up requires explicit confirmation and supports cancellation', () => {
  const reminder = { id: 'r1', title: 'Call Rahul', date: '2099-11-29', time: '17:00' };
  const conversation = new ConversationManager();
  conversation.setPendingClarification({
    intent: 'delete_reminder',
    reminderId: reminder.id,
    taskDescription: reminder.title,
    missingInformation: ['confirmation']
  });

  const confirmed = conversation.resolveFollowUp({
    text: 'yes',
    parsed: { intent: 'general_conversation', confidence: 0.6 },
    reminders: [reminder]
  });
  assert.equal(confirmed.intent, 'delete_reminder');
  assert.equal(confirmed.confirmed, true);
  assert.equal(confirmed.reminderId, reminder.id);

  conversation.setPendingClarification({
    intent: 'delete_reminder',
    reminderId: reminder.id,
    taskDescription: reminder.title,
    missingInformation: ['confirmation']
  });
  const cancelled = conversation.resolveFollowUp({
    text: 'no',
    parsed: { intent: 'general_conversation', confidence: 0.6 },
    reminders: [reminder]
  });
  assert.equal(cancelled.intent, 'cancel_operation');
  assert.equal(conversation.pendingClarification, null);
});

test('create, update, query, duplicate guard, and confirmed delete use the reminder store workflow', async () => {
  const store = createStore({
    values: new Map(),
    getItem(key) { return this.values.get(key) || null; },
    setItem(key, value) { this.values.set(key, String(value)); },
    removeItem(key) { this.values.delete(key); }
  });
  const now = new Date(2026, 0, 1);
  const validate = (draft, ignoreId = null) => validateReminderInput(draft, {
    existingReminders: store.getReminders(),
    ignoreId,
    now
  });
  const draft = { title: 'Call Rahul', date: '2027-01-02', time: '17:00' };

  const created = createReminderFromDraft({ store, draft, language: 'en', validate });
  assert.equal(created.ok, true);
  assert.equal(store.getReminders().length, 1);
  assert.equal(createReminderFromDraft({ store, draft, language: 'en', validate }).ok, false);

  const updated = updateReminderFromIntent({
    store,
    target: created.reminder,
    patch: { time: '18:00' },
    validate
  });
  assert.equal(updated.ok, true);
  assert.equal(updated.reminder.time, '18:00');
  assert.deepEqual(findReminderMatches(store.getReminders(), {
    date: '2027-01-02',
    taskDescription: 'Rahul'
  }).map((item) => item.id), [created.reminder.id]);

  const second = createReminderFromDraft({
    store,
    draft: { ...draft, title: 'Call Rahul', time: '19:00' },
    language: 'en',
    validate
  });
  assert.equal(second.ok, true);
  const conflictingEdit = updateReminderFromIntent({
    store,
    target: created.reminder,
    patch: { time: '19:00' },
    validate
  });
  assert.equal(conflictingEdit.ok, false);
  assert.equal(conflictingEdit.validation.errorCode, 'duplicate');
  assert.equal(store.getReminders().find((item) => item.id === created.reminder.id).time, '18:00');

  assert.equal(deleteReminderFromIntent({
    store,
    reminderId: created.reminder.id
  }).reason, 'confirmation_required');
  assert.equal(store.getReminders().length, 2);
  const conversation = new ConversationManager();
  conversation.setPendingClarification({
    intent: 'delete_reminder',
    reminderId: created.reminder.id,
    taskDescription: created.reminder.title,
    missingInformation: ['confirmation']
  });
  const confirmation = await recognizeIntent('yes', 'en', now, {
    conversationManager: conversation,
    reminders: store.getReminders(),
    fetchImpl: async () => ({ ok: false })
  });
  assert.equal(confirmation.intent, 'delete_reminder');
  assert.equal(confirmation.confirmed, true);
  assert.equal(deleteReminderFromIntent({
    store,
    reminderId: created.reminder.id,
    confirmed: confirmation.confirmed
  }).ok, true);
  assert.equal(store.getReminders().length, 1);
});
