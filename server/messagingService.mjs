import { createHash, randomUUID } from 'node:crypto';
import {
  chmodSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync
} from 'node:fs';
import path from 'node:path';

const VALID_CHANNELS = new Set(['sms', 'whatsapp']);
const TERMINAL_STATUSES = new Set(['delivered', 'failed']);
const OUTBOUND_FIELDS = new Set(['recipient', 'channel', 'message', 'idempotencyKey']);
const DEFAULT_OPTOUT_FILE = '.data/message-opt-outs.json';

function readOptOuts(filePath) {
  try {
    const stored = JSON.parse(readFileSync(filePath, 'utf8'));
    if (!Array.isArray(stored) || stored.some((recipient) => !isE164(recipient))) {
      throw new Error('Invalid messaging opt-out store format.');
    }
    return new Set(stored);
  } catch (error) {
    if (error?.code === 'ENOENT') return new Set();
    throw error;
  }
}

function persistOptOuts(filePath, recipients) {
  mkdirSync(path.dirname(filePath), { recursive: true, mode: 0o700 });
  const temporaryPath = `${filePath}.${process.pid}.${randomUUID()}.tmp`;
  writeFileSync(temporaryPath, `${JSON.stringify([...recipients].sort(), null, 2)}\n`, {
    encoding: 'utf8',
    mode: 0o600
  });
  chmodSync(temporaryPath, 0o600);
  renameSync(temporaryPath, filePath);
}

export function isE164(value) {
  return typeof value === 'string' && /^\+[1-9]\d{7,14}$/.test(value);
}

export function validateOutboundMessage(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { valid: false, error: 'invalid_request' };
  }
  if (Object.keys(input).some((key) => !OUTBOUND_FIELDS.has(key))) {
    return { valid: false, error: 'invalid_request' };
  }
  if (!isE164(input.recipient)) {
    return { valid: false, error: 'invalid_recipient' };
  }
  if (!VALID_CHANNELS.has(input.channel)) {
    return { valid: false, error: 'invalid_channel' };
  }
  if (typeof input.message !== 'string' || !input.message.trim() || input.message.trim().length > 1000) {
    return { valid: false, error: 'invalid_message' };
  }
  if (
    typeof input.idempotencyKey !== 'string' ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(input.idempotencyKey)
  ) {
    return { valid: false, error: 'invalid_idempotency_key' };
  }
  return {
    valid: true,
    value: {
      recipient: input.recipient,
      channel: input.channel,
      message: input.message.trim(),
      idempotencyKey: input.idempotencyKey
    }
  };
}

export function normalizeMessageStatus(status) {
  if (['queued', 'accepted', 'sending', 'scheduled'].includes(status)) return 'pending';
  if (status === 'sent') return 'sent';
  if (status === 'delivered' || status === 'read') return 'delivered';
  if (['failed', 'undelivered', 'canceled'].includes(status)) return 'failed';
  return null;
}

function messageFingerprint({ recipient, channel, message }) {
  return createHash('sha256')
    .update(`${channel}\0${recipient}\0${message}`)
    .digest('hex');
}

export function createMessagingService({
  provider,
  allowedRecipients = process.env.TWILIO_ALLOWED_RECIPIENTS || '',
  consentedRecipients = process.env.TWILIO_CONSENTED_RECIPIENTS || '',
  optOutFile = process.env.MESSAGE_OPTOUT_FILE || DEFAULT_OPTOUT_FILE,
  maxRecords = 1000,
  now = () => new Date().toISOString()
} = {}) {
  const allowed = new Set(
    allowedRecipients.split(',').map((recipient) => recipient.trim()).filter(isE164)
  );
  const consented = new Set(
    consentedRecipients.split(',').map((recipient) => recipient.trim()).filter(isE164)
  );
  const resolvedOptOutFile = path.resolve(optOutFile);
  const optedOut = readOptOuts(resolvedOptOutFile);
  const records = new Map();
  const earlyStatuses = new Map();
  const idempotency = new Map();
  const inboundIds = new Set();
  const inFlight = new Set();

  function trimMap(map) {
    while (map.size > maxRecords) {
      map.delete(map.keys().next().value);
    }
  }

  function isConfigured(channel) {
    return Boolean(provider?.isConfigured?.(channel));
  }

  return {
    isConfigured,
    isRecipientAllowed: (recipient) => allowed.has(recipient),
    isRecipientConsented: (recipient) => consented.has(recipient),
    isRecipientOptedOut: (recipient) => optedOut.has(recipient),
    optOutRecipient(recipient) {
      if (!isE164(recipient)) return false;
      if (optedOut.has(recipient)) return true;
      const next = new Set(optedOut);
      next.add(recipient);
      persistOptOuts(resolvedOptOutFile, next);
      optedOut.add(recipient);
      return true;
    },
    getStatus(id) {
      const record = records.get(id);
      return record ? { ...record } : null;
    },
    async send(input) {
      const validation = validateOutboundMessage(input);
      if (!validation.valid) {
        return { ok: false, statusCode: 400, error: validation.error };
      }
      const value = validation.value;
      if (!allowed.has(value.recipient)) {
        return { ok: false, statusCode: 403, error: 'recipient_not_allowed' };
      }
      if (!consented.has(value.recipient)) {
        return { ok: false, statusCode: 403, error: 'recipient_consent_required' };
      }
      if (optedOut.has(value.recipient)) {
        return { ok: false, statusCode: 403, error: 'recipient_opted_out' };
      }
      if (!isConfigured(value.channel)) {
        return { ok: false, statusCode: 503, error: 'messaging_not_configured' };
      }

      const fingerprint = messageFingerprint(value);
      const previous = idempotency.get(value.idempotencyKey);
      if (previous) {
        if (previous.fingerprint !== fingerprint) {
          return { ok: false, statusCode: 409, error: 'idempotency_conflict' };
        }
        return previous.result;
      }

      if (inFlight.has(value.idempotencyKey)) {
        return { ok: false, statusCode: 409, error: 'message_in_progress' };
      }
      inFlight.add(value.idempotencyKey);
      try {
        const sent = await provider.send({
          recipient: value.recipient,
          channel: value.channel,
          message: value.message
        });
        if (!sent || typeof sent.id !== 'string' || !sent.id) {
          const result = {
            ok: false,
            statusCode: 502,
            error: 'messaging_provider_invalid_response'
          };
          idempotency.set(value.idempotencyKey, { fingerprint, result });
          trimMap(idempotency);
          return result;
        }
        const record = {
          messageId: sent.id,
          channel: value.channel,
          status: normalizeMessageStatus(sent.status) || 'pending',
          createdAt: now(),
          updatedAt: now()
        };
        const earlyStatus = earlyStatuses.get(record.messageId);
        if (earlyStatus) {
          record.status = earlyStatus;
          earlyStatuses.delete(record.messageId);
        }
        records.set(record.messageId, record);
        trimMap(records);
        const result = {
          ok: true,
          value: { messageId: record.messageId, channel: record.channel, status: record.status }
        };
        idempotency.set(value.idempotencyKey, { fingerprint, result });
        trimMap(idempotency);
        return result;
      } catch (error) {
        const retryable = error?.status === 429;
        const statusCode = retryable ? 503 : 502;
        const result = {
          ok: false,
          statusCode,
          error: retryable
            ? 'messaging_provider_rate_limited'
            : error?.status >= 400 && error?.status < 500
              ? 'messaging_provider_rejected'
              : 'message_outcome_unknown',
          retryable
        };
        if (!retryable) {
          idempotency.set(value.idempotencyKey, { fingerprint, result });
          trimMap(idempotency);
        }
        return result;
      } finally {
        inFlight.delete(value.idempotencyKey);
      }
    },
    updateStatus(messageId, providerStatus) {
      const record = records.get(messageId);
      const nextStatus = normalizeMessageStatus(providerStatus);
      if (!nextStatus) return false;
      if (!record) {
        earlyStatuses.set(messageId, nextStatus);
        trimMap(earlyStatuses);
        return false;
      }
      if (TERMINAL_STATUSES.has(record.status) && record.status !== nextStatus) return false;
      if (record.status === 'sent' && nextStatus === 'pending') return false;
      record.status = nextStatus;
      record.updatedAt = now();
      return true;
    },
    claimInbound(messageId) {
      if (inboundIds.has(messageId) || inFlight.has(`inbound:${messageId}`)) return false;
      inFlight.add(`inbound:${messageId}`);
      return true;
    },
    completeInbound(messageId) {
      inFlight.delete(`inbound:${messageId}`);
      inboundIds.add(messageId);
      trimMap(inboundIds);
    },
    releaseInbound(messageId) {
      inFlight.delete(`inbound:${messageId}`);
    }
  };
}

export function getTwilioConfiguration(env = process.env) {
  const publicBaseUrl = typeof env.TWILIO_PUBLIC_BASE_URL === 'string'
    ? env.TWILIO_PUBLIC_BASE_URL.replace(/\/+$/, '')
    : '';
  let validPublicBaseUrl = false;
  try {
    const parsed = new URL(publicBaseUrl);
    validPublicBaseUrl = parsed.protocol === 'https:' && parsed.pathname === '/' &&
      !parsed.search && !parsed.hash && !parsed.username && !parsed.password;
  } catch {
    validPublicBaseUrl = false;
  }
  return {
    accountSid: env.TWILIO_ACCOUNT_SID || '',
    authToken: env.TWILIO_AUTH_TOKEN || '',
    smsFrom: env.TWILIO_SMS_FROM || '',
    whatsappFrom: env.TWILIO_WHATSAPP_FROM || '',
    publicBaseUrl: validPublicBaseUrl ? publicBaseUrl : '',
    webhookReady: Boolean(env.TWILIO_AUTH_TOKEN && validPublicBaseUrl)
  };
}
