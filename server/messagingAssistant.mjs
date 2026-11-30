import { createStore, validateReminderInput } from '../js/store.js';
import { ConversationManager } from '../js/conversationManager.js';
import {
  detectCommandLanguage,
  parseReminderClarification,
  recognizeIntent
} from '../js/intentParser.js';
import {
  createReminderFromDraft,
  deleteReminderFromIntent,
  findReminderMatches,
  updateReminderFromIntent
} from '../js/reminderOperations.js';
import {
  composeContextualResponse,
  composeOperationResponse
} from '../js/responseComposer.js';
import { formatFriendlyDate, formatTime12h } from '../js/utils.js';

const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_SESSIONS = 500;
const INTENT_ENDPOINT = 'http://sahaj-internal/api/ai/chat';

function createMemoryStorage() {
  const values = new Map();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: (key) => values.delete(key)
  };
}

function localizedDate(date, language) {
  return date ? formatFriendlyDate(date, language) : '';
}

function getMissingFields(parsed) {
  const fields = new Set(parsed.missingFields || []);
  for (const item of parsed.missingInformation || []) {
    if (item === 'taskDescription') fields.add('title');
    if (item === 'date') fields.add('date');
    if (item === 'time') fields.add('time');
  }
  if (!parsed.title && !parsed.taskDescription) fields.add('title');
  if (!parsed.date) fields.add('date');
  if (!parsed.time) fields.add('time');
  return [...fields];
}

function contextFlags(session) {
  return {
    hasLastReminder: Boolean(session.conversation.getLastReminder(session.store.getReminders())),
    lastOperation: session.lastOperation,
    hasReminderDraft: Boolean(session.pendingCreate)
  };
}

function createSession(now) {
  return {
    store: createStore(createMemoryStorage()),
    conversation: new ConversationManager({ now: () => now().getTime() }),
    pendingCreate: null,
    lastOperation: null,
    lastUsedAt: now().getTime()
  };
}

export function createMessagingAssistant({
  aiProvider,
  now = () => new Date(),
  sessionTtlMs = SESSION_TTL_MS,
  maxSessions = MAX_SESSIONS
} = {}) {
  const sessions = new Map();

  function getSession(sender) {
    const timestamp = now().getTime();
    for (const [key, session] of sessions) {
      if (timestamp - session.lastUsedAt > sessionTtlMs) sessions.delete(key);
    }
    let session = sessions.get(sender);
    if (!session) {
      session = createSession(now);
      sessions.set(sender, session);
    }
    session.lastUsedAt = timestamp;
    sessions.delete(sender);
    sessions.set(sender, session);
    while (sessions.size > maxSessions) {
      sessions.delete(sessions.keys().next().value);
    }
    return session;
  }

  async function recognize(text, language, session) {
    const fetchImpl = async (_url, request) => {
      if (!aiProvider?.isConfigured?.()) return { ok: false, json: async () => ({}) };
      try {
        const input = JSON.parse(request.body);
        const result = await aiProvider.classifyIntent({
          text: input.text,
          language: input.language,
          now: input.now,
          context: input.context
        });
        return { ok: true, json: async () => result };
      } catch {
        return { ok: false, json: async () => ({}) };
      }
    };

    return recognizeIntent(text, language, now(), {
      endpoint: INTENT_ENDPOINT,
      fetchImpl,
      conversationManager: session.conversation,
      reminders: session.store.getReminders(),
      lastOperation: session.lastOperation,
      hasReminderDraft: Boolean(session.pendingCreate)
    });
  }

  function validation(session, draft, ignoreId = null) {
    return validateReminderInput(draft, {
      existingReminders: session.store.getReminders(),
      ignoreId,
      allowPast: false,
      now: now()
    });
  }

  function clarification(language, parsed) {
    const missing = getMissingFields(parsed);
    return composeContextualResponse({
      type: 'clarify-create',
      language,
      title: parsed.title || parsed.taskDescription,
      missingFields: missing
    });
  }

  function createReminder(session, draft, language) {
    const result = createReminderFromDraft({
      store: session.store,
      draft,
      language,
      validate: (value) => validation(session, value)
    });
    if (!result.ok) {
      const errorCode = result.validation?.errorCode;
      if (errorCode) {
        return composeContextualResponse({
          type: 'validation-error',
          language,
          errorMessage: validationMessage(errorCode, language)
        });
      }
      return composeOperationResponse({ operation: 'create', confirmed: false, language });
    }
    session.pendingCreate = null;
    session.lastOperation = 'create';
    session.conversation.clearPendingClarification();
    session.conversation.rememberReminderAction('create', result.reminder);
    return composeOperationResponse({
      operation: 'create',
      confirmed: true,
      language,
      title: result.reminder.title,
      when: `${localizedDate(result.reminder.date, language)}, ${formatTime12h(result.reminder.time)}`
    });
  }

  function validationMessage(errorCode, language) {
    const messages = {
      missing_title: language === 'hi' ? 'कृपया रिमाइंडर का काम बताएं।' : 'Please say what the reminder is for.',
      invalid_date: language === 'hi' ? 'यह तारीख़ सही नहीं है।' : 'That date is not valid.',
      invalid_time: language === 'hi' ? 'यह समय सही नहीं है।' : 'That time is not valid.',
      past_datetime: language === 'hi' ? 'यह समय बीत चुका है। भविष्य की तारीख़ और समय चुनें।' : 'That time has passed. Choose a future date and time.',
      duplicate: language === 'hi' ? 'ऐसा रिमाइंडर पहले से मौजूद है।' : 'That reminder already exists.'
    };
    return messages[errorCode] || composeOperationResponse({
      operation: 'create',
      confirmed: false,
      language
    });
  }

  function resolveTarget(session, parsed, text) {
    return session.conversation.resolveReminder({
      reference: text,
      reminderId: parsed.reminderId,
      taskDescription: parsed.taskDescription || parsed.title,
      reminders: session.store.getReminders()
    });
  }

  function processPendingCreate(text, language, session) {
    if (/^(cancel|stop|no|nahi|nahin|रद्द|नहीं|नही)$/i.test(text.trim())) {
      session.pendingCreate = null;
      session.conversation.clearPendingClarification();
      return composeContextualResponse({ type: 'cancel-confirmed', language });
    }
    const draft = parseReminderClarification(text, session.pendingCreate, language, now());
    session.pendingCreate = draft;
    const missing = getMissingFields(draft);
    if (missing.length) {
      return clarification(language, { ...draft, taskDescription: draft.title, missingFields: missing });
    }
    return createReminder(session, draft, language);
  }

  function processUpdate(session, parsed, text, language) {
    const target = resolveTarget(session, parsed, text);
    if (target.status !== 'resolved') {
      if (target.status === 'ambiguous') {
        return composeContextualResponse({ type: 'clarify-target', language });
      }
      session.conversation.setPendingClarification({
        intent: 'edit_reminder',
        taskDescription: parsed.taskDescription || '',
        missingInformation: ['reminderId']
      });
      return composeContextualResponse({ type: 'clarify-target', language });
    }
    const patch = {};
    if (parsed.date) patch.date = parsed.date;
    if (parsed.time) patch.time = parsed.time;
    if (parsed.title && parsed.title !== target.reminder.title &&
        !/(reminder|change|update|edit|that|just|last|it)/i.test(parsed.title)) {
      patch.title = parsed.title;
    }
    if (!Object.keys(patch).length) {
      session.conversation.setPendingClarification({
        intent: 'edit_reminder',
        reminderId: target.reminder.id,
        taskDescription: target.reminder.title,
        missingInformation: ['date or time']
      });
      return composeContextualResponse({ type: 'clarify-change', language });
    }
    const result = updateReminderFromIntent({
      store: session.store,
      target: target.reminder,
      patch,
      validate: (draft, ignoreId) => validation(session, draft, ignoreId)
    });
    if (!result.ok) {
      if (result.reason === 'invalid' && result.validation?.errorCode) {
        return composeContextualResponse({
          type: 'validation-error',
          language,
          errorMessage: validationMessage(result.validation.errorCode, language)
        });
      }
      return composeOperationResponse({ operation: 'update', confirmed: false, language });
    }
    session.lastOperation = 'update';
    session.conversation.clearPendingClarification();
    session.conversation.rememberReminderAction('update', result.reminder);
    const change = [
      patch.title ? `task ${patch.title}` : '',
      patch.date ? localizedDate(patch.date, language) : '',
      patch.time ? formatTime12h(patch.time) : ''
    ].filter(Boolean).join(', ');
    return composeOperationResponse({
      operation: 'update',
      confirmed: true,
      language,
      title: result.reminder.title,
      change
    });
  }

  function processDelete(session, parsed, text, language) {
    const target = resolveTarget(session, parsed, text);
    if (target.status !== 'resolved') {
      if (target.status === 'ambiguous') {
        return composeContextualResponse({ type: 'clarify-target', language });
      }
      session.conversation.setPendingClarification({
        intent: 'delete_reminder',
        taskDescription: parsed.taskDescription || '',
        missingInformation: ['reminderId']
      });
      return composeContextualResponse({ type: 'clarify-target', language });
    }
    if (parsed.confirmed !== true) {
      session.conversation.setPendingClarification({
        intent: 'delete_reminder',
        reminderId: target.reminder.id,
        taskDescription: target.reminder.title,
        missingInformation: ['confirmation']
      });
      return composeContextualResponse({
        type: 'confirm-delete',
        language,
        title: target.reminder.title
      });
    }
    const result = deleteReminderFromIntent({
      store: session.store,
      reminderId: target.reminder.id,
      confirmed: true
    });
    if (!result.ok) {
      return composeOperationResponse({ operation: 'delete', confirmed: false, language });
    }
    session.lastOperation = 'delete';
    session.conversation.clearPendingClarification();
    session.conversation.rememberReminderAction('delete', result.reminder);
    return composeOperationResponse({
      operation: 'delete',
      confirmed: true,
      language,
      title: result.reminder.title
    });
  }

  function processQuery(session, parsed, language) {
    if (parsed.dateNeedsClarification) {
      return composeContextualResponse({ type: 'clarify-next-week', language });
    }
    const reminders = session.store.getReminders();
    const matches = findReminderMatches(reminders, {
      date: parsed.date || null,
      taskDescription: parsed.taskDescription || parsed.title || '',
      excludeReminderIds: parsed.excludeReminderIds || []
    });
    session.conversation.rememberReminderList(matches, {
      date: parsed.date || null,
      taskDescription: parsed.taskDescription || parsed.title || ''
    });
    if (!matches.length) return composeContextualResponse({ type: 'no-results', language });
    return composeContextualResponse({
      type: 'list',
      language,
      dateLabel: localizedDate(parsed.date, language),
      items: matches.map((item) => ({
        title: item.title,
        when: `${localizedDate(item.date, language)}, ${formatTime12h(item.time)}`
      }))
    });
  }

  async function handleMessage({ sender, text, language }) {
    if (typeof sender !== 'string' || !sender || typeof text !== 'string' || !text.trim()) {
      return { reply: composeContextualResponse({ type: 'unsupported', language: language || 'en' }) };
    }
    const detectedLanguage = detectCommandLanguage(text, language || 'en');
    const session = getSession(sender);

    if (session.pendingCreate) {
      return { reply: processPendingCreate(text, detectedLanguage, session), aiAvailable: Boolean(aiProvider?.isConfigured?.()) };
    }

    const parsed = await recognize(text, detectedLanguage, session);
    let reply;
    switch (parsed.intent) {
      case 'create_reminder': {
        const draft = {
          title: parsed.title || parsed.taskDescription || '',
          date: parsed.date || '',
          time: parsed.time || ''
        };
        const missing = getMissingFields({ ...parsed, ...draft, missingFields: parsed.missingFields });
        if (missing.length) {
          session.pendingCreate = draft;
          reply = clarification(detectedLanguage, {
            ...parsed,
            ...draft,
            missingFields: missing
          });
        } else {
          reply = createReminder(session, draft, detectedLanguage);
        }
        break;
      }
      case 'edit_reminder':
      case 'set_date_time':
        reply = processUpdate(session, parsed, text, detectedLanguage);
        break;
      case 'delete_reminder':
        reply = processDelete(session, parsed, text, detectedLanguage);
        break;
      case 'list_reminders':
      case 'search_reminders':
      case 'query_reminders':
        reply = processQuery(session, parsed, detectedLanguage);
        break;
      case 'cancel_operation':
        session.pendingCreate = null;
        session.conversation.clearPendingClarification();
        reply = composeContextualResponse({ type: 'cancel-confirmed', language: detectedLanguage });
        break;
      case 'general_conversation':
        reply = composeContextualResponse({
          type: 'general',
          language: detectedLanguage,
          modelReply: parsed.reply
        });
        break;
      default:
        reply = composeContextualResponse({ type: 'unsupported', language: detectedLanguage });
    }

    return {
      reply,
      aiAvailable: Boolean(aiProvider?.isConfigured?.()),
      intent: parsed.intent
    };
  }

  return { handleMessage };
}
