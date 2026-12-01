const DEFAULT_ENDPOINT = '/api/ai/chat';

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export function normalizeAIIntent(payload) {
  if (!isPlainObject(payload)) return null;
  const allowed = new Set([
    'create_reminder',
    'update_reminder',
    'edit_reminder',
    'delete_reminder',
    'query_reminders',
    'search_reminders',
    'list_reminders',
    'set_date_time',
    'cancel_operation',
    'general_conversation',
    'prepare_message',
    'read_aloud',
    'open_reminders',
    'open_help',
    'change_language',
    'answer',
    'unknown'
  ]);
  if (!allowed.has(payload.intent)) return null;
  const confidence = Number(payload.confidence);
  const missingInformation = Array.isArray(payload.missingInformation)
    ? payload.missingInformation.filter((item) => typeof item === 'string').slice(0, 5)
    : [];
  const intent = payload.intent;
  const action = typeof payload.action === 'string' ? payload.action : '';
  const legacyIntent = {
    edit_reminder: 'update_reminder',
    set_date_time: 'update_reminder',
    search_reminders: 'query_reminders',
    list_reminders: 'query_reminders',
    cancel_operation: 'cancel_operation',
    general_conversation: 'answer'
  }[intent] || intent;
  const date = typeof payload.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(payload.date)
    ? payload.date
    : null;
  const time = typeof payload.time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(payload.time)
    ? payload.time
    : null;
  return {
    intent,
    legacyIntent,
    action: action || intent,
    taskDescription: typeof payload.taskDescription === 'string' ? payload.taskDescription.trim() : '',
    reminderId: typeof payload.reminderId === 'string' && payload.reminderId.length <= 120
      ? payload.reminderId
      : null,
    confidence: Number.isFinite(confidence) && confidence >= 0 && confidence <= 1 ? confidence : 0,
    missingInformation,
    title: typeof payload.title === 'string' ? payload.title.trim() : '',
    date,
    time,
    recipient: typeof payload.recipient === 'string' ? payload.recipient : '',
    message: typeof payload.message === 'string' ? payload.message : '',
    text: typeof payload.text === 'string' ? payload.text : '',
    targetLang: ['en', 'hi', 'hinglish'].includes(payload.targetLang) ? payload.targetLang : null,
    reply: typeof payload.reply === 'string' ? payload.reply : ''
  };
}

export async function requestAIIntent({
  text,
  language = 'en',
  now = new Date(),
  context = {},
  preferences = {},
  endpoint = DEFAULT_ENDPOINT,
  fetchImpl = globalThis.fetch,
  timeoutMs = 12_000
} = {}) {
  if (!text || typeof fetchImpl !== 'function') return null;

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller
    ? setTimeout(() => controller.abort(), timeoutMs)
    : null;

  try {
    const response = await fetchImpl(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text,
        language,
        now: now.toISOString(),
        context,
        preferences
      }),
      signal: controller?.signal
    });
    if (!response.ok) return null;
    const payload = await response.json();
    return normalizeAIIntent(payload);
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}
