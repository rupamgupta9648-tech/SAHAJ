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
const PENDING_DRAFT_TTL_MS = 10 * 60 * 1000;
const MAX_SESSIONS = 500;
const MAX_REMINDERS_PER_SENDER = 250;
const MAX_REMINDER_TITLE_LENGTH = 160;
const MAX_REPLY_ITEMS = 5;
const SESSION_SWEEP_INTERVAL_MS = 15 * 60 * 1000;
const INTENT_ENDPOINT = '/api/ai/chat';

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

function scopedTitle(title, language) {
  if (language === 'hi') return `इस चैट का ${title}`;
  if (language === 'hinglish') return `chat ka ${title}`;
  return `message reminder for ${title}`;
}

function isCancelMessage(text) {
  return /^(?:cancel(?:\s+(?:it|this|that|the reminder|the change))?|stop|no|nahi|nahin|mat karo|forget it|रद्द(?:\s+करो)?|नहीं|नही)$/i.test(
    String(text || '').trim()
  );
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
  if (parsed.title || parsed.taskDescription) fields.delete('title');
  if (parsed.date) fields.delete('date');
  if (parsed.time) fields.delete('time');
  return [...fields];
}

function createSession(now) {
  return {
    store: createStore(createMemoryStorage()),
    conversation: new ConversationManager({ now: () => now().getTime() }),
    pendingCreate: null,
    pendingCreateAt: null,
    pendingTargetSelection: null,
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
  const senderQueues = new Map();

  function pruneExpiredSessions() {
    const timestamp = now().getTime();
    for (const [key, session] of sessions) {
      if (timestamp - session.lastUsedAt > sessionTtlMs) sessions.delete(key);
    }
  }

  function getSession(sender) {
    const timestamp = now().getTime();
    pruneExpiredSessions();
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
    if (String(draft.title || '').length > MAX_REMINDER_TITLE_LENGTH) {
      return composeContextualResponse({
        type: 'validation-error',
        language,
        errorMessage: language === 'hi'
          ? 'रिमाइंडर का नाम 160 अक्षरों से छोटा रखें।'
          : language === 'hinglish'
            ? 'Reminder ka naam 160 characters se chhota rakhein.'
            : 'Keep the reminder description to 160 characters or fewer.'
      });
    }
    if (session.store.getReminders().length >= MAX_REMINDERS_PER_SENDER) {
      return composeContextualResponse({
        type: 'create-failed',
        language
      });
    }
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
    session.pendingCreateAt = null;
    session.lastOperation = 'create';
    session.conversation.clearPendingClarification();
    session.conversation.rememberReminderAction('create', result.reminder);
    return composeOperationResponse({
      operation: 'create',
      confirmed: true,
      language,
      title: scopedTitle(result.reminder.title, language),
      when: `${localizedDate(result.reminder.date, language)}, ${formatTime12h(result.reminder.time)}`
    });
  }

  function validationMessage(errorCode, language) {
    const messages = {
      missing_title: {
        en: 'Please say what the reminder is for.',
        hi: 'कृपया रिमाइंडर का काम बताएं।',
        hinglish: 'Reminder kis kaam ke liye hai, batayein.'
      },
      invalid_date: {
        en: 'That date is not valid.',
        hi: 'यह तारीख़ सही नहीं है।',
        hinglish: 'Yeh date sahi nahi hai.'
      },
      invalid_time: {
        en: 'That time is not valid.',
        hi: 'यह समय सही नहीं है।',
        hinglish: 'Yeh time sahi nahi hai.'
      },
      past_datetime: {
        en: 'That time has passed. Choose a future date and time.',
        hi: 'यह समय बीत चुका है। भविष्य की तारीख़ और समय चुनें।',
        hinglish: 'Yeh time beet gaya hai. Future date aur time chunein.'
      },
      duplicate: {
        en: 'That reminder already exists.',
        hi: 'ऐसा रिमाइंडर पहले से मौजूद है।',
        hinglish: 'Yeh reminder pehle se maujood hai.'
      }
    };
    return messages[errorCode]?.[language] || messages[errorCode]?.en || composeOperationResponse({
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
    if (isCancelMessage(text)) {
      session.pendingCreate = null;
      session.pendingCreateAt = null;
      session.conversation.clearPendingClarification();
      return composeContextualResponse({ type: 'cancel-confirmed', language });
    }
    const draft = parseReminderClarification(text, session.pendingCreate, language, now());
    session.pendingCreate = draft;
    session.pendingCreateAt = now().getTime();
    const missing = getMissingFields(draft);
    if (missing.length) {
      return clarification(language, { ...draft, taskDescription: draft.title, missingFields: missing });
    }
    return createReminder(session, draft, language);
  }

  function processUpdate(session, parsed, text, language) {
    if (parsed.confidence < 0.85) {
      return composeContextualResponse({ type: 'clarify-change', language });
    }
    const target = resolveTarget(session, parsed, text);
    if (target.status !== 'resolved') {
      if (target.status === 'ambiguous') {
        session.pendingTargetSelection = {
          intent: 'edit_reminder',
          candidateIds: target.candidates.slice(0, MAX_REPLY_ITEMS).map((item) => item.id),
          totalCandidates: target.candidates.length,
          timestamp: now().getTime()
        };
        return ambiguousTargetResponse(target.candidates.slice(0, MAX_REPLY_ITEMS), language, target.candidates.length);
      }
      session.conversation.setPendingClarification({
        intent: 'edit_reminder',
        taskDescription: parsed.taskDescription || '',
        missingInformation: ['reminderId']
      });
      return composeContextualResponse({ type: 'clarify-target', language });
    }
    const patch = {};
    if (parsed.date && parsed.date !== target.reminder.date) patch.date = parsed.date;
    if (parsed.time && parsed.time !== target.reminder.time) patch.time = parsed.time;
    if (parsed.title && parsed.title !== target.reminder.title &&
        !/(reminder|change|update|edit|that|just|last|it)/i.test(parsed.title)) {
      if (parsed.title.length > MAX_REMINDER_TITLE_LENGTH) {
        return composeContextualResponse({
          type: 'validation-error',
          language,
          errorMessage: language === 'hi'
            ? 'रिमाइंडर का नाम 160 अक्षरों से छोटा रखें।'
            : language === 'hinglish'
              ? 'Reminder ka naam 160 characters se chhota rakhein.'
              : 'Keep the reminder description to 160 characters or fewer.'
        });
      }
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
      title: scopedTitle(result.reminder.title, language),
      change
    });
  }

  function processDelete(session, parsed, text, language) {
    if (parsed.confidence < 0.85) {
      return composeContextualResponse({ type: 'clarify-target', language });
    }
    const target = resolveTarget(session, parsed, text);
    if (target.status !== 'resolved') {
      if (target.status === 'ambiguous') {
        session.pendingTargetSelection = {
          intent: 'delete_reminder',
          candidateIds: target.candidates.slice(0, MAX_REPLY_ITEMS).map((item) => item.id),
          totalCandidates: target.candidates.length,
          timestamp: now().getTime()
        };
        return ambiguousTargetResponse(target.candidates.slice(0, MAX_REPLY_ITEMS), language, target.candidates.length);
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
        title: scopedTitle(target.reminder.title, language)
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
      title: scopedTitle(result.reminder.title, language)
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
    if (!matches.length) {
      const noResults = {
        en: 'I could not find any matching message reminders. Device reminders are not available in this chat.',
        hinglish: 'Is chat ke message reminders mein kuch nahi mila. Phone ke reminders yahan available nahi hain.',
        hi: 'इस चैट के संदेश वाले रिमाइंडर नहीं मिले। फ़ोन के रिमाइंडर यहाँ उपलब्ध नहीं हैं।'
      };
      return noResults[language] || noResults.en;
    }
    const response = composeContextualResponse({
      type: 'list',
      language,
      dateLabel: [
        localizedDate(parsed.date, language),
        language === 'hi' ? 'संदेश वाले रिमाइंडर' : language === 'hinglish' ? 'message reminders' : 'message reminders'
      ].filter(Boolean).join(', '),
      items: matches.slice(0, MAX_REPLY_ITEMS).map((item) => ({
        title: item.title,
        when: `${localizedDate(item.date, language)}, ${formatTime12h(item.time)}`
      }))
    });
    if (matches.length <= MAX_REPLY_ITEMS) return response;
    const remaining = matches.length - MAX_REPLY_ITEMS;
    const more = {
      en: ` Showing ${MAX_REPLY_ITEMS} of ${matches.length}; ${remaining} more.`,
      hinglish: ` ${MAX_REPLY_ITEMS} mein se dikha raha hoon; ${remaining} aur hain.`,
      hi: ` ${matches.length} में से ${MAX_REPLY_ITEMS} दिखाए गए; ${remaining} और हैं।`
    };
    return `${response}${more[language] || more.en}`;
  }

  function ambiguousTargetResponse(candidates, language, total = candidates.length) {
    const labels = candidates.map((item, index) =>
      `${index + 1}) ${item.title}, ${localizedDate(item.date, language)}, ${formatTime12h(item.time)}`
    );
    const more = total > candidates.length
      ? language === 'hi'
        ? ` और ${total - candidates.length} भी हैं।`
        : language === 'hinglish'
          ? ` Aur ${total - candidates.length} bhi hain.`
          : ` ${total - candidates.length} more exist.`
      : '';
    if (language === 'hi') return `कई रिमाइंडर मिले: ${labels.join('; ')}।${more} इनमें से नंबर बताएं।`;
    if (language === 'hinglish') return `Kai reminders mile: ${labels.join('; ')}.${more} Number batayein.`;
    return `I found multiple message reminders: ${labels.join('; ')}.${more} Reply with the number you mean.`;
  }

  function selectPendingTarget(session, text) {
    const pending = session.pendingTargetSelection;
    if (!pending) return null;
    const candidates = pending.candidateIds
      .map((id) => session.store.getReminders().find((item) => item.id === id))
      .filter(Boolean);
    const normalized = text.trim().toLowerCase();
    const ordinalMatch = normalized.match(/^(?:number\s*)?([1-9]\d*)$/);
    const words = {
      first: 1,
      '1st': 1,
      pehla: 1,
      pehli: 1,
      'पहला': 1,
      'पहली': 1,
      second: 2,
      '2nd': 2,
      doosra: 2,
      dusra: 2,
      'दूसरा': 2,
      'दूसरी': 2,
      third: 3,
      '3rd': 3,
      teesra: 3,
      'तीसरा': 3
    };
    const number = Number(ordinalMatch?.[1]) || words[normalized];
    if (!number || !candidates[number - 1]) return null;
    return { reminder: candidates[number - 1], intent: pending.intent };
  }

  async function processMessage({ sender, text, language }) {
    if (typeof sender !== 'string' || !sender || typeof text !== 'string' || !text.trim()) {
      return { reply: composeContextualResponse({ type: 'unsupported', language: language || 'en' }) };
    }
    const detectedLanguage = detectCommandLanguage(text, language || 'en');
    if (text.trim().length > 1000) {
      return {
        reply: composeContextualResponse({ type: 'unsupported', language: detectedLanguage }),
        aiAvailable: Boolean(aiProvider?.isConfigured?.())
      };
    }
    const session = getSession(sender);

    if (
      session.pendingCreate &&
      session.pendingCreateAt !== null &&
      now().getTime() - session.pendingCreateAt <= PENDING_DRAFT_TTL_MS
    ) {
      return { reply: processPendingCreate(text, detectedLanguage, session), aiAvailable: Boolean(aiProvider?.isConfigured?.()) };
    }
    session.pendingCreate = null;
    session.pendingCreateAt = null;
    if (
      session.pendingTargetSelection &&
      now().getTime() - session.pendingTargetSelection.timestamp > PENDING_DRAFT_TTL_MS
    ) {
      session.pendingTargetSelection = null;
    }
    if (session.pendingTargetSelection && isCancelMessage(text)) {
      session.pendingTargetSelection = null;
      session.conversation.clearPendingClarification();
      return {
        reply: composeContextualResponse({ type: 'cancel-confirmed', language: detectedLanguage }),
        aiAvailable: Boolean(aiProvider?.isConfigured?.())
      };
    }

    let parsed = await recognize(text, detectedLanguage, session);
    if (session.pendingTargetSelection) {
      const selected = selectPendingTarget(session, text);
      if (!selected) {
        const candidates = session.pendingTargetSelection.candidateIds
          .map((id) => session.store.getReminders().find((item) => item.id === id))
          .filter(Boolean);
        return {
          reply: ambiguousTargetResponse(
            candidates,
            detectedLanguage,
            session.pendingTargetSelection.totalCandidates
          ),
          aiAvailable: Boolean(aiProvider?.isConfigured?.())
        };
      }
      session.pendingTargetSelection = null;
      session.conversation.clearPendingClarification();
      parsed = {
        ...parsed,
        intent: selected.intent,
        reminderId: selected.reminder.id,
        taskDescription: selected.reminder.title,
        title: selected.reminder.title,
        date: null,
        time: null,
        confidence: 0.99,
        needsClarification: false,
        missingInformation: [],
        confirmed: false
      };
    }
    let reply;
    switch (parsed.intent) {
      case 'create_reminder': {
        if (parsed.confidence < 0.7) {
          reply = composeContextualResponse({ type: 'unsupported', language: detectedLanguage });
          break;
        }
        const draft = {
          title: parsed.title || parsed.taskDescription || '',
          date: parsed.date || '',
          time: parsed.time || ''
        };
        const missing = getMissingFields({ ...parsed, ...draft, missingFields: parsed.missingFields });
        if (missing.length) {
          session.pendingCreate = draft;
          session.pendingCreateAt = now().getTime();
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
        session.pendingCreateAt = null;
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

  function handleMessage(input) {
    const sender = input?.sender;
    if (typeof sender !== 'string' || !sender) {
      return processMessage(input);
    }
    const previous = senderQueues.get(sender) || Promise.resolve();
    const current = previous.catch(() => {}).then(() => processMessage(input));
    senderQueues.set(sender, current);
    current.finally(() => {
      if (senderQueues.get(sender) === current) senderQueues.delete(sender);
    }).catch(() => {});
    return current;
  }

  const cleanupTimer = setInterval(pruneExpiredSessions, SESSION_SWEEP_INTERVAL_MS);
  cleanupTimer.unref?.();

  return {
    handleMessage,
    dispose() {
      clearInterval(cleanupTimer);
      sessions.clear();
      senderQueues.clear();
    }
  };
}
