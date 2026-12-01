const MESSAGE_ENDPOINT = '/api/messages';
const SEND_TIMEOUT_MS = 15_000;

async function readResponse(response) {
  let payload = {};
  try {
    payload = await response.json();
  } catch {
    payload = {};
  }
  if (!response.ok) {
    const error = new Error(typeof payload.error === 'string' ? payload.error : 'request_failed');
    error.status = response.status;
    error.retryable = payload.retryable === true || response.status === 429;
    throw error;
  }
  return payload;
}

export async function sendMessage({
  recipient,
  message,
  channel,
  idempotencyKey,
  fetchImpl = globalThis.fetch
} = {}) {
  if (typeof fetchImpl !== 'function') throw new Error('network_unavailable');
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), SEND_TIMEOUT_MS) : null;
  try {
    const response = await fetchImpl(`${MESSAGE_ENDPOINT}/send`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': idempotencyKey
      },
      body: JSON.stringify({ recipient, message, channel }),
      signal: controller?.signal
    });
    const payload = await readResponse(response);
    if (
      typeof payload.messageId !== 'string' ||
      !payload.messageId ||
      payload.channel !== channel ||
      !['pending', 'sent', 'delivered', 'failed'].includes(payload.status)
    ) {
      const error = new Error('messaging_provider_invalid_response');
      error.outcomeUnknown = true;
      throw error;
    }
    return payload;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function getMessageStatus(messageId, {
  fetchImpl = globalThis.fetch,
  timeoutMs = SEND_TIMEOUT_MS
} = {}) {
  if (typeof fetchImpl !== 'function') throw new Error('network_unavailable');
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const response = await fetchImpl(`${MESSAGE_ENDPOINT}/${encodeURIComponent(messageId)}`, {
      headers: { Accept: 'application/json' },
      signal: controller?.signal
    });
    const payload = await readResponse(response);
    if (
      payload.messageId !== messageId ||
      !['sms', 'whatsapp'].includes(payload.channel) ||
      !['pending', 'sent', 'delivered', 'failed'].includes(payload.status)
    ) {
      throw new Error('messaging_provider_invalid_response');
    }
    return payload;
  } finally {
    if (timer) clearTimeout(timer);
  }
}
