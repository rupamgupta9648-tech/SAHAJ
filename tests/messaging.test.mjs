import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import twilio from 'twilio';
import { createApp } from '../server/app.js';
import {
  createMessagingService,
  getTwilioConfiguration,
  isE164,
  normalizeMessageStatus,
  validateOutboundMessage
} from '../server/messagingService.mjs';
import { createTwilioMessagingProvider } from '../server/twilioMessagingProvider.mjs';
import { createMessagingAssistant } from '../server/messagingAssistant.mjs';
import { getMessageStatus, sendMessage } from '../js/messagingClient.js';
import { renderMessageReviewScreen } from '../js/screens/messageReview.js';

const ALLOWED_NUMBER = '+14155552671';
const SECOND_NUMBER = '+14155552672';
const PUBLIC_URL = 'https://sahaj.example.test';

async function withServer(app, run) {
  const server = createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  try {
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
}

function createFakeProvider({
  configuredChannels = ['sms', 'whatsapp'],
  send = null,
  validateWebhook = null
} = {}) {
  const sent = [];
  let nextId = 1;
  const provider = {
    sent,
    isConfigured: (channel) => configuredChannels.includes(channel),
    async send(input) {
      sent.push(input);
      if (send) return send(input);
      return { id: `SM${String(nextId++).padStart(32, '0')}`, status: 'queued' };
    },
    isWebhookConfigured: () => true,
    getWebhookUrl: (pathAndQuery) => `${PUBLIC_URL}${pathAndQuery}`,
    validateWebhook: validateWebhook || ((signature, url) =>
      signature === 'valid-signature' && url.startsWith(PUBLIC_URL))
  };
  return provider;
}

function createAIProvider(classifyIntent = async () => ({ intent: 'list_reminders', reply: '' })) {
  return {
    isConfigured: () => true,
    classifyIntent
  };
}

function makeApp({
  messagingProvider = createFakeProvider(),
  messagingService,
  aiProvider = createAIProvider(),
  ...options
} = {}) {
  const service = messagingService || createMessagingService({
    provider: messagingProvider,
    allowedRecipients: ALLOWED_NUMBER,
    consentedRecipients: ALLOWED_NUMBER
  });
  return createApp({
    provider: aiProvider,
    messagingProvider,
    messagingService: service,
    ...options
  });
}

function sendPayload(overrides = {}) {
  return {
    recipient: ALLOWED_NUMBER,
    channel: 'sms',
    message: 'I will be home soon.',
    ...overrides
  };
}

function postInboundForTest(baseUrl, body, sid) {
  return fetch(`${baseUrl}/api/messages/webhooks/twilio/incoming`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'X-Twilio-Signature': 'valid-signature'
    },
    body: new URLSearchParams({
      From: ALLOWED_NUMBER,
      To: '+14155550000',
      Body: body,
      MessageSid: `SM${String(sid).padStart(32, '0')}`
    })
  });
}

test('validates outbound message fields and international phone numbers', () => {
  const valid = { ...sendPayload(), idempotencyKey: randomUUID() };
  assert.equal(isE164(ALLOWED_NUMBER), true);
  assert.equal(isE164('4155552671'), false);
  assert.equal(validateOutboundMessage(valid).valid, true);
  assert.equal(
    validateOutboundMessage({ ...valid, callbackUrl: 'https://attacker.example' }).error,
    'invalid_request'
  );
  assert.equal(validateOutboundMessage({ ...valid, recipient: 'daughter' }).error, 'invalid_recipient');
  assert.equal(validateOutboundMessage({ ...valid, channel: 'carrier-pigeon' }).error, 'invalid_channel');
  assert.equal(validateOutboundMessage({ ...valid, message: ' ' }).error, 'invalid_message');
  assert.equal(validateOutboundMessage({ ...valid, message: 'x'.repeat(1001) }).error, 'invalid_message');
  assert.equal(validateOutboundMessage({ ...valid, idempotencyKey: 'not-a-uuid' }).error, 'invalid_idempotency_key');
  assert.equal(normalizeMessageStatus('queued'), 'pending');
  assert.equal(normalizeMessageStatus('sent'), 'sent');
  assert.equal(normalizeMessageStatus('delivered'), 'delivered');
  assert.equal(normalizeMessageStatus('read'), 'delivered');
  assert.equal(normalizeMessageStatus('undelivered'), 'failed');
  assert.equal(normalizeMessageStatus('unknown'), null);
});

test('send endpoint enforces recipient allowlisting and idempotency without exposing message content', async () => {
  const messagingProvider = createFakeProvider();
  const app = makeApp({ messagingProvider });
  const idempotencyKey = randomUUID();

  await withServer(app, async (baseUrl) => {
    const invalid = await fetch(`${baseUrl}/api/messages/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyKey },
      body: JSON.stringify(sendPayload({ recipient: 'daughter' }))
    });
    assert.equal(invalid.status, 400);
    assert.deepEqual(await invalid.json(), { error: 'invalid_recipient' });

    const blocked = await fetch(`${baseUrl}/api/messages/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': randomUUID() },
      body: JSON.stringify(sendPayload({ recipient: SECOND_NUMBER }))
    });
    assert.equal(blocked.status, 403);
    assert.deepEqual(await blocked.json(), { error: 'recipient_not_allowed' });

    const response = await fetch(`${baseUrl}/api/messages/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyKey },
      body: JSON.stringify(sendPayload())
    });
    assert.equal(response.status, 202);
    const result = await response.json();
    assert.deepEqual(result, {
      messageId: 'SM00000000000000000000000000000001',
      channel: 'sms',
      status: 'pending'
    });
    assert.equal(JSON.stringify(result).includes(ALLOWED_NUMBER), false);
    assert.equal(JSON.stringify(result).includes('I will be home soon.'), false);
    assert.equal(messagingProvider.sent.length, 1);

    const duplicate = await fetch(`${baseUrl}/api/messages/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyKey },
      body: JSON.stringify(sendPayload())
    });
    assert.equal(duplicate.status, 202);
    assert.deepEqual(await duplicate.json(), result);
    assert.equal(messagingProvider.sent.length, 1);

    const conflict = await fetch(`${baseUrl}/api/messages/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyKey },
      body: JSON.stringify(sendPayload({ message: 'A different message.' }))
    });
    assert.equal(conflict.status, 409);

    const status = await fetch(`${baseUrl}/api/messages/${result.messageId}`);
    assert.equal(status.status, 200);
    assert.equal((await status.json()).status, 'pending');
  });
});

test('outbound delivery requires both an allowlisted recipient and recorded opt-in', async () => {
  const provider = createFakeProvider();
  const service = createMessagingService({
    provider,
    allowedRecipients: `${ALLOWED_NUMBER},${SECOND_NUMBER}`,
    consentedRecipients: ALLOWED_NUMBER
  });
  const noConsent = await service.send({
    ...sendPayload({ recipient: SECOND_NUMBER }),
    idempotencyKey: randomUUID()
  });
  assert.deepEqual(noConsent, {
    ok: false,
    statusCode: 403,
    error: 'recipient_consent_required'
  });
  assert.equal(provider.sent.length, 0);

  const consented = await service.send({
    ...sendPayload(),
    idempotencyKey: randomUUID()
  });
  assert.equal(consented.ok, true);
  assert.equal(provider.sent.length, 1);
});

test('STOP persists sender opt-out and blocks future outbound delivery', async () => {
  const directory = mkdtempSync(path.join(tmpdir(), 'sahaj-optout-'));
  const optOutFile = path.join(directory, 'opt-outs.json');
  try {
    const messagingProvider = createFakeProvider();
    let aiCalls = 0;
    const service = createMessagingService({
      provider: messagingProvider,
      allowedRecipients: `${ALLOWED_NUMBER},${SECOND_NUMBER}`,
      consentedRecipients: `${ALLOWED_NUMBER},${SECOND_NUMBER}`,
      optOutFile
    });
    const app = makeApp({
      messagingProvider,
      messagingService: service,
      aiProvider: createAIProvider(async () => {
        aiCalls += 1;
        return aiIntent('unknown');
      })
    });
    await withServer(app, async (baseUrl) => {
      const unsubscribe = await postInboundForTest(baseUrl, 'STOP', 7);
      assert.match(await unsubscribe.text(), /You are unsubscribed/);
      assert.equal(service.isRecipientOptedOut(ALLOWED_NUMBER), true);
      assert.equal(statSync(optOutFile).mode & 0o777, 0o600);

      const ignored = await postInboundForTest(baseUrl, 'Remind me to call Rahul tomorrow at 5 PM', 8);
      assert.equal(await ignored.text(), '<?xml version="1.0" encoding="UTF-8"?><Response/>');
      const start = await postInboundForTest(baseUrl, 'START', 9);
      assert.equal(await start.text(), '<?xml version="1.0" encoding="UTF-8"?><Response/>');
      assert.equal(service.isRecipientOptedOut(SECOND_NUMBER), false);
      assert.equal(aiCalls, 0);
    });

    const restoredService = createMessagingService({
      provider: messagingProvider,
      allowedRecipients: ALLOWED_NUMBER,
      consentedRecipients: ALLOWED_NUMBER,
      optOutFile
    });
    assert.equal(restoredService.isRecipientOptedOut(ALLOWED_NUMBER), true);
    const send = await restoredService.send({
      ...sendPayload(),
      idempotencyKey: randomUUID()
    });
    assert.deepEqual(send, {
      ok: false,
      statusCode: 403,
      error: 'recipient_opted_out'
    });
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('provider rate limits can be safely retried with the same idempotency key', async () => {
  let attempts = 0;
  const messagingProvider = createFakeProvider({
    send: async () => {
      attempts += 1;
      if (attempts === 1) {
        const error = new Error('provider rate limited');
        error.status = 429;
        throw error;
      }
      return { id: 'SM_RETRIED', status: 'queued' };
    }
  });
  const app = makeApp({ messagingProvider });
  const idempotencyKey = randomUUID();

  await withServer(app, async (baseUrl) => {
    const request = () => fetch(`${baseUrl}/api/messages/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyKey },
      body: JSON.stringify(sendPayload())
    });
    const rateLimited = await request();
    assert.equal(rateLimited.status, 503);
    assert.deepEqual(await rateLimited.json(), {
      error: 'messaging_provider_rate_limited',
      retryable: true
    });

    const retried = await request();
    assert.equal(retried.status, 202);
    assert.deepEqual(await retried.json(), {
      messageId: 'SM_RETRIED',
      channel: 'sms',
      status: 'pending'
    });
    assert.equal(attempts, 2);

    const duplicate = await request();
    assert.equal(duplicate.status, 202);
    assert.equal(attempts, 2);
  });
});

test('ambiguous provider failures are cached and never retried as a second send', async () => {
  let attempts = 0;
  const messagingProvider = createFakeProvider({
    send: async () => {
      attempts += 1;
      throw new Error('connection lost after request');
    }
  });
  const app = makeApp({ messagingProvider });
  const idempotencyKey = randomUUID();

  await withServer(app, async (baseUrl) => {
    const request = () => fetch(`${baseUrl}/api/messages/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyKey },
      body: JSON.stringify(sendPayload())
    });
    const first = await request();
    assert.equal(first.status, 502);
    assert.deepEqual(await first.json(), { error: 'message_outcome_unknown' });
    const duplicate = await request();
    assert.equal(duplicate.status, 502);
    assert.deepEqual(await duplicate.json(), { error: 'message_outcome_unknown' });
    assert.equal(attempts, 1);
  });
});

test('reports provider failures safely and blocks sends when channel or credentials are unavailable', async () => {
  const failingProvider = createFakeProvider({
    send: async () => {
      const error = new Error('provider response with account details');
      error.status = 429;
      throw error;
    }
  });
  const app = makeApp({ messagingProvider: failingProvider });
  const idempotencyKey = randomUUID();

  await withServer(app, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/messages/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyKey },
      body: JSON.stringify(sendPayload())
    });
    assert.equal(response.status, 503);
    const body = await response.text();
    assert.deepEqual(JSON.parse(body), {
      error: 'messaging_provider_rate_limited',
      retryable: true
    });
    assert.equal(body.includes('account details'), false);
  });

  const unconfigured = makeApp({
    messagingProvider: createFakeProvider({ configuredChannels: [] })
  });
  await withServer(unconfigured, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/messages/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': randomUUID() },
      body: JSON.stringify(sendPayload())
    });
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), { error: 'messaging_not_configured' });
  });
});

test('outbound sends have per-IP and global rate limits', async () => {
  const app = makeApp({
    messageSendRateLimitMax: 1,
    messageGlobalRateLimitMax: 10,
    rateLimitWindowMs: 60_000
  });
  await withServer(app, async (baseUrl) => {
    const request = () => fetch(`${baseUrl}/api/messages/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': randomUUID() },
      body: JSON.stringify(sendPayload())
    });
    assert.equal((await request()).status, 202);
    const limited = await request();
    assert.equal(limited.status, 429);
    assert.deepEqual(await limited.json(), { error: 'rate_limited' });
  });
});

test('message-send CORS permits the idempotency header only for configured browser origins', async () => {
  const app = makeApp({ allowedOrigins: ['http://localhost:8080'] });
  await withServer(app, async (baseUrl) => {
    const allowed = await fetch(`${baseUrl}/api/messages/send`, {
      method: 'OPTIONS',
      headers: {
        Origin: 'http://localhost:8080',
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'content-type,idempotency-key'
      }
    });
    assert.equal(allowed.status, 204);
    assert.equal(allowed.headers.get('access-control-allow-origin'), 'http://localhost:8080');
    assert.match(allowed.headers.get('access-control-allow-headers'), /Idempotency-Key/i);

    const denied = await fetch(`${baseUrl}/api/messages/send`, {
      method: 'OPTIONS',
      headers: {
        Origin: 'https://untrusted.example',
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'content-type,idempotency-key'
      }
    });
    assert.equal(denied.headers.get('access-control-allow-origin'), null);
  });
});

test('Twilio status webhooks require a valid signature and update only normalized statuses', async () => {
  const messagingProvider = createFakeProvider();
  const service = createMessagingService({
    provider: messagingProvider,
    allowedRecipients: ALLOWED_NUMBER,
    consentedRecipients: ALLOWED_NUMBER
  });
  const app = makeApp({ messagingProvider, messagingService: service });
  let messageId;

  await withServer(app, async (baseUrl) => {
    const sent = await fetch(`${baseUrl}/api/messages/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': randomUUID() },
      body: JSON.stringify(sendPayload())
    });
    messageId = (await sent.json()).messageId;

    const callback = () => fetch(`${baseUrl}/api/messages/webhooks/twilio/status`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'X-Twilio-Signature': 'valid-signature'
      },
      body: new URLSearchParams({ MessageSid: messageId, MessageStatus: 'delivered' })
    });
    const delivered = await callback();
    assert.equal(delivered.status, 204);
    const status = await fetch(`${baseUrl}/api/messages/${messageId}`);
    assert.equal((await status.json()).status, 'delivered');

    const invalid = await fetch(`${baseUrl}/api/messages/webhooks/twilio/status`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'X-Twilio-Signature': 'invalid'
      },
      body: new URLSearchParams({ MessageSid: messageId, MessageStatus: 'failed' })
    });
    assert.equal(invalid.status, 403);
    const unchanged = await fetch(`${baseUrl}/api/messages/${messageId}`);
    assert.equal((await unchanged.json()).status, 'delivered');

    const malformed = await fetch(`${baseUrl}/api/messages/webhooks/twilio/status`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'X-Twilio-Signature': 'valid-signature'
      },
      body: new URLSearchParams({ MessageSid: 'not-a-twilio-sid', MessageStatus: 'queued' })
    });
    assert.equal(malformed.status, 400);
  });
});

test('inbound webhook uses the conversational pipeline and scopes reminder queries to messaging data', async () => {
  let classified;
  let classifyCount = 0;
  const aiProvider = createAIProvider(async (input) => {
    classified = input;
    classifyCount += 1;
    return { intent: 'list_reminders', reply: '' };
  });
  const messagingProvider = createFakeProvider();
  const app = makeApp({ messagingProvider, aiProvider });
  const fields = {
    From: `whatsapp:${ALLOWED_NUMBER}`,
    To: 'whatsapp:+14155550000',
    Body: 'What reminders do I have tomorrow?',
    MessageSid: 'SM00000000000000000000000000000001'
  };

  await withServer(app, async (baseUrl) => {
    const request = () => fetch(`${baseUrl}/api/messages/webhooks/twilio/incoming`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'X-Twilio-Signature': 'valid-signature'
      },
      body: new URLSearchParams(fields)
    });
    const response = await request();
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), /text\/xml/);
    const xml = await response.text();
    assert.match(xml, /Device reminders are not available in this chat/);
    assert.equal(classified.text, fields.Body);
    assert.deepEqual(classified.context, {
      hasLastReminder: false,
      lastOperation: null,
      hasReminderDraft: false,
      hasPendingClarification: false
    });
    assert.equal(classifyCount, 1);

    const duplicate = await request();
    assert.equal(duplicate.status, 200);
    assert.equal(await duplicate.text(), '<?xml version="1.0" encoding="UTF-8"?><Response/>');
    assert.equal(classifyCount, 1);
  });

  function aiIntent(intent, fields = {}) {
    return {
      intent,
      action: intent,
      taskDescription: '',
      title: '',
      date: null,
      time: null,
      reminderId: null,
      confidence: 0.99,
      missingInformation: [],
      recipient: '',
      message: '',
      text: '',
      targetLang: null,
      reply: '',
      ...fields
    };
  }

  async function postInbound(baseUrl, body, sid) {
    return fetch(`${baseUrl}/api/messages/webhooks/twilio/incoming`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'X-Twilio-Signature': 'valid-signature'
      },
      body: new URLSearchParams({
        From: ALLOWED_NUMBER,
        To: '+14155550000',
        Body: body,
        MessageSid: `SM${String(sid).padStart(32, '0')}`
      })
    });
  }

  test('incoming messages create, edit, list, and confirmed-delete only the sender messaging reminders', async () => {
    const classified = [];
    const aiProvider = createAIProvider(async ({ text, ...context }) => {
      classified.push({ text, ...context });
      if (text.startsWith('Remind me')) {
        return aiIntent('create_reminder', {
          action: 'create',
          title: 'Call Rahul',
          taskDescription: 'Call Rahul',
          date: '2099-01-01',
          time: '17:00'
        });
      }
      if (text.startsWith('Change it')) {
        return aiIntent('edit_reminder', { action: 'edit', time: '18:00' });
      }
      if (text.startsWith('What reminders')) {
        return aiIntent('list_reminders', { action: 'list', date: '2099-01-01' });
      }
      if (text.startsWith('Delete')) {
        return aiIntent('delete_reminder', {
          action: 'delete',
          title: 'Call Rahul',
          taskDescription: 'Call Rahul'
        });
      }
      return aiIntent('unknown');
    });
    const app = makeApp({ aiProvider });
    await withServer(app, async (baseUrl) => {
      const created = await postInbound(baseUrl, 'Remind me to call Rahul on January 1, 2099 at 5 PM', 11);
      assert.match(await created.text(), /Reminder set: message reminder for Call Rahul/);

      const updated = await postInbound(baseUrl, 'Change it to 6 PM', 12);
      assert.match(await updated.text(), /Updated message reminder for Call Rahul: 6:00 PM/);

      const listed = await postInbound(baseUrl, 'What reminders do I have on January 1, 2099?', 13);
      assert.match(await listed.text(), /Call Rahul, 1 Jan 2099, 6:00 PM/);

      const deletePrompt = await postInbound(baseUrl, 'Delete the Call Rahul reminder', 14);
      assert.match(await deletePrompt.text(), /delete the message reminder for Call Rahul/);
      const deleted = await postInbound(baseUrl, 'yes', 15);
      assert.match(await deleted.text(), /Deleted the message reminder for Call Rahul reminder/);

      const empty = await postInbound(baseUrl, 'What reminders do I have on January 1, 2099?', 16);
      assert.match(await empty.text(), /Device reminders are not available in this chat/);
      assert.equal(classified.length, 6);
      assert.equal(classified[1].context.hasLastReminder, true);
      assert.equal(classified[1].context.lastOperation, 'create');
      assert.equal(JSON.stringify(classified).includes(ALLOWED_NUMBER), false);
    });
  });

  test('messaging asks for missing create details and accepts date/time as a follow-up', async () => {
    const aiProvider = createAIProvider(async ({ text }) => {
      if (text === 'Remind me to call Rahul') {
        return aiIntent('create_reminder', {
          action: 'create',
          title: 'Call Rahul',
          taskDescription: 'Call Rahul',
          missingInformation: ['date', 'time']
        });
      }
      throw new Error('Pending draft should consume the next turn without another AI request.');
    });
    const app = makeApp({ aiProvider });
    await withServer(app, async (baseUrl) => {
      const prompt = await postInbound(baseUrl, 'Remind me to call Rahul', 21);
      assert.match(await prompt.text(), /What date and time should I use/);
      const confirmed = await postInbound(baseUrl, 'January 1, 2099 at 5 PM', 22);
      assert.match(await confirmed.text(), /Reminder set: message reminder for Call Rahul/);
    });
  });

  test('ambiguous messaging reminder targets are clarified, selected, and confirmed before deletion', async () => {
    const aiProvider = createAIProvider(async ({ text }) => {
      if (text.startsWith('Create first')) {
        return aiIntent('create_reminder', {
          action: 'create',
          title: 'Call Rahul',
          taskDescription: 'Call Rahul',
          date: '2099-01-01',
          time: '17:00'
        });
      }
      if (text.startsWith('Create second')) {
        return aiIntent('create_reminder', {
          action: 'create',
          title: 'Call Rahul',
          taskDescription: 'Call Rahul',
          date: '2099-01-02',
          time: '17:00'
        });
      }
      if (text.startsWith('Delete')) {
        return aiIntent('delete_reminder', {
          action: 'delete',
          taskDescription: 'Call Rahul',
          title: 'Call Rahul'
        });
      }
      const date = text.includes('January 1') ? '2099-01-01' :
        text.includes('January 2') ? '2099-01-02' : null;
      return aiIntent('list_reminders', { action: 'list', date });
    });
    const app = makeApp({ aiProvider });
    await withServer(app, async (baseUrl) => {
      assert.match(await (await postInbound(baseUrl, 'Create first reminder', 31)).text(), /Reminder set/);
      assert.match(await (await postInbound(baseUrl, 'Create second reminder', 32)).text(), /Reminder set/);
      const ambiguous = await postInbound(baseUrl, 'Delete Call Rahul', 33);
      assert.match(await ambiguous.text(), /Reply with the number you mean/);
      const confirm = await postInbound(baseUrl, '2', 34);
      assert.match(await confirm.text(), /Do you want me to delete/);
      assert.match(await (await postInbound(baseUrl, 'yes', 35)).text(), /Deleted the/);
      const firstDate = await postInbound(baseUrl, 'Show reminders on January 1, 2099', 36);
      assert.match(await firstDate.text(), /could not find any matching message reminders/);
      const secondDate = await postInbound(baseUrl, 'Show reminders on January 2, 2099', 37);
      assert.match(await secondDate.text(), /Call Rahul/);
    });
  });

  test('AI unavailability falls back to the existing English reminder parser', async () => {
    const app = makeApp({
      aiProvider: {
        isConfigured: () => false,
        classifyIntent: async () => {
          throw new Error('AI should not be called when unconfigured');
        }
      }
    });
    await withServer(app, async (baseUrl) => {
      const response = await postInbound(
        baseUrl,
        'Remind me to call Rahul tomorrow at 5 PM',
        41
      );
      assert.equal(response.status, 200);
      assert.match(await response.text(), /Reminder set: message reminder for Call Rahul/);
    });
  });

  test('messaging supports Hinglish, general conversation, and duplicate-create protection', async () => {
    const receivedLanguages = [];
    const aiProvider = createAIProvider(async ({ text, language }) => {
      receivedLanguages.push(language);
      if (text.startsWith('Mujhe')) {
        return aiIntent('create_reminder', {
          action: 'create',
          title: 'Call Dadi',
          taskDescription: 'Call Dadi',
          date: '2099-01-03',
          time: '09:00'
        });
      }
      if (text === 'Hello SAHAJ') {
        return aiIntent('general_conversation', {
          action: 'conversation',
          reply: 'Hello! How can I help you today?'
        });
      }
      return aiIntent('list_reminders', { action: 'list' });
    });
    const app = makeApp({ aiProvider });
    await withServer(app, async (baseUrl) => {
      const first = await postInbound(
        baseUrl,
        'Mujhe kal subah 9 baje Dadi ko call karne yaad dilana',
        51
      );
      assert.match(await first.text(), /Reminder set ho gaya: chat ka Call Dadi/);

      const duplicate = await postInbound(
        baseUrl,
        'Mujhe kal subah 9 baje Dadi ko call karne yaad dilana',
        52
      );
      assert.match(await duplicate.text(), /pehle se maujood hai/);

      const general = await postInbound(baseUrl, 'Hello SAHAJ', 53);
      assert.match(await general.text(), /Hello! How can I help you today/);
      assert.equal(receivedLanguages[0], 'hinglish');
    });
  });

  test('messaging context and sender-owned reminders expire with the messaging session', async () => {
    let timestamp = new Date('2026-01-01T10:00:00Z');
    const assistant = createMessagingAssistant({
      now: () => new Date(timestamp),
      sessionTtlMs: 1000,
      aiProvider: createAIProvider(async ({ text }) => {
        if (text === 'create') {
          return aiIntent('create_reminder', {
            action: 'create',
            title: 'Call Rahul',
            taskDescription: 'Call Rahul',
            date: '2099-01-01',
            time: '17:00'
          });
        }
        return aiIntent('edit_reminder', { action: 'edit', time: '18:00' });
      })
    });
    await assistant.handleMessage({ sender: ALLOWED_NUMBER, text: 'create', language: 'en' });
    timestamp = new Date(timestamp.getTime() + 1001);
    const result = await assistant.handleMessage({
      sender: ALLOWED_NUMBER,
      text: 'Change it to 6 PM',
      language: 'en'
    });
    assert.match(result.reply, /Which reminder do you mean/);
  });

  test('pending create clarifications expire after the short-term context window', async () => {
    let timestamp = new Date('2026-01-01T10:00:00Z');
    const assistant = createMessagingAssistant({
      now: () => new Date(timestamp),
      aiProvider: createAIProvider(async ({ text }) => text === 'Remind me to call Rahul'
        ? aiIntent('create_reminder', {
          action: 'create',
          title: 'Call Rahul',
          taskDescription: 'Call Rahul',
          missingInformation: ['date', 'time']
        })
        : aiIntent('unknown'))
    });
    const prompt = await assistant.handleMessage({
      sender: ALLOWED_NUMBER,
      text: 'Remind me to call Rahul',
      language: 'en'
    });
    assert.match(prompt.reply, /What date and time should I use/);
    timestamp = new Date(timestamp.getTime() + 10 * 60 * 1000 + 1);
    const expired = await assistant.handleMessage({
      sender: ALLOWED_NUMBER,
      text: 'January 1, 2099 at 5 PM',
      language: 'en'
    });
    assert.match(expired.reply, /did not understand|remind you about/i);
  });
});

test('inbound webhook rejects malformed payloads and ignores non-allowlisted senders', async () => {
  let classified = 0;
  const app = makeApp({
    aiProvider: createAIProvider(async () => {
      classified += 1;
      return { intent: 'general_conversation', reply: 'Hello.' };
    })
  });
  const headers = {
    'Content-Type': 'application/x-www-form-urlencoded',
    'X-Twilio-Signature': 'valid-signature'
  };
  await withServer(app, async (baseUrl) => {
    const malformed = await fetch(`${baseUrl}/api/messages/webhooks/twilio/incoming`, {
      method: 'POST',
      headers,
      body: new URLSearchParams({
        From: `whatsapp:${ALLOWED_NUMBER}`,
        To: 'whatsapp:+14155550000',
        Body: '   ',
        MessageSid: 'SM00000000000000000000000000000002'
      })
    });
    assert.equal(malformed.status, 400);

    const blocked = await fetch(`${baseUrl}/api/messages/webhooks/twilio/incoming`, {
      method: 'POST',
      headers,
      body: new URLSearchParams({
        From: `whatsapp:${SECOND_NUMBER}`,
        To: 'whatsapp:+14155550000',
        Body: 'Hello',
        MessageSid: 'SM00000000000000000000000000000003'
      })
    });
    assert.equal(blocked.status, 200);
    assert.equal(await blocked.text(), '<?xml version="1.0" encoding="UTF-8"?><Response/>');
    assert.equal(classified, 0);
  });
});

test('inbound webhook does not send oversized message text to the AI provider', async () => {
  let classified = 0;
  const app = makeApp({
    aiProvider: createAIProvider(async () => {
      classified += 1;
      return aiIntent('general_conversation');
    })
  });
  await withServer(app, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/messages/webhooks/twilio/incoming`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'X-Twilio-Signature': 'valid-signature'
      },
      body: new URLSearchParams({
        From: ALLOWED_NUMBER,
        To: '+14155550000',
        Body: 'x'.repeat(1001),
        MessageSid: `SM${String(81).padStart(32, '0')}`
      })
    });
    assert.equal(response.status, 200);
    assert.match(await response.text(), /did not understand/);
    assert.equal(classified, 0);
  });
});

test('Twilio adapter keeps credentials server-side and builds channel-specific API requests', async () => {
  const requests = [];
  const client = {
    messages: {
      async create(options) {
        requests.push(options);
        return { sid: 'SM123', status: 'queued' };
      }
    }
  };
  const provider = createTwilioMessagingProvider({
    env: {
      TWILIO_ACCOUNT_SID: 'AC123',
      TWILIO_AUTH_TOKEN: 'server-secret',
      TWILIO_SMS_FROM: '+14155550000',
      TWILIO_WHATSAPP_FROM: '+14155550001',
      TWILIO_PUBLIC_BASE_URL: PUBLIC_URL
    },
    client
  });

  assert.equal(provider.isConfigured('sms'), true);
  assert.equal(provider.isConfigured('whatsapp'), true);
  assert.deepEqual(await provider.send({
    recipient: ALLOWED_NUMBER,
    channel: 'sms',
    message: 'SMS'
  }), { id: 'SM123', status: 'queued' });
  await provider.send({ recipient: ALLOWED_NUMBER, channel: 'whatsapp', message: 'WhatsApp' });
  assert.equal(requests[0].from, '+14155550000');
  assert.equal(requests[0].to, ALLOWED_NUMBER);
  assert.equal(requests[0].statusCallback, `${PUBLIC_URL}/api/messages/webhooks/twilio/status`);
  assert.equal(requests[1].from, 'whatsapp:+14155550001');
  assert.equal(requests[1].to, `whatsapp:${ALLOWED_NUMBER}`);
  assert.equal(getTwilioConfiguration({
    TWILIO_AUTH_TOKEN: 'token',
    TWILIO_PUBLIC_BASE_URL: 'http://localhost:8080'
  }).webhookReady, false);

  const withoutCallbacks = createTwilioMessagingProvider({
    env: {
      TWILIO_ACCOUNT_SID: 'AC123',
      TWILIO_AUTH_TOKEN: 'server-secret',
      TWILIO_SMS_FROM: '+14155550000'
    },
    client
  });
  assert.equal(withoutCallbacks.isConfigured('sms'), false);
});

test('Twilio adapter verifies callbacks with the official SDK and canonical HTTPS URL', () => {
  const authToken = 'test-auth-token';
  const provider = createTwilioMessagingProvider({
    env: {
      TWILIO_ACCOUNT_SID: 'AC123',
      TWILIO_AUTH_TOKEN: authToken,
      TWILIO_SMS_FROM: '+14155550000',
      TWILIO_PUBLIC_BASE_URL: PUBLIC_URL
    },
    client: { messages: { create: async () => ({ sid: 'SM123', status: 'queued' }) } }
  });
  const path = '/api/messages/webhooks/twilio/status';
  const url = `${PUBLIC_URL}${path}`;
  const params = { MessageSid: 'SM123', MessageStatus: 'delivered' };
  const signature = twilio.getExpectedTwilioSignature(authToken, url, params);
  assert.equal(provider.isWebhookConfigured(), true);
  assert.equal(provider.getWebhookUrl(path), url);
  assert.equal(provider.validateWebhook(signature, url, params), true);
  assert.equal(provider.validateWebhook('not-valid', url, params), false);
});

test('frontend messaging client sends channel and idempotency key and reads delivery status', async () => {
  const requests = [];
  const responses = [
    new Response(JSON.stringify({ messageId: 'SM123', channel: 'sms', status: 'pending' }), {
      status: 202,
      headers: { 'Content-Type': 'application/json' }
    }),
    new Response(JSON.stringify({ messageId: 'SM123', channel: 'sms', status: 'delivered' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    })
  ];
  const fetchImpl = async (url, options) => {
    requests.push({ url, options });
    return responses.shift();
  };
  const idempotencyKey = randomUUID();
  const sent = await sendMessage({
    recipient: ALLOWED_NUMBER,
    channel: 'sms',
    message: 'Hello',
    idempotencyKey,
    fetchImpl
  });
  assert.equal(sent.status, 'pending');
  assert.equal(requests[0].url, '/api/messages/send');
  assert.equal(requests[0].options.headers['Idempotency-Key'], idempotencyKey);
  assert.deepEqual(JSON.parse(requests[0].options.body), {
    recipient: ALLOWED_NUMBER,
    channel: 'sms',
    message: 'Hello'
  });
  assert.equal((await getMessageStatus('SM123', { fetchImpl })).status, 'delivered');
  assert.equal(requests[1].url, '/api/messages/SM123');
});

test('frontend messaging client rejects malformed provider responses as uncertain outcomes', async () => {
  await assert.rejects(
    sendMessage({
      recipient: ALLOWED_NUMBER,
      channel: 'sms',
      message: 'Hello',
      idempotencyKey: randomUUID(),
      fetchImpl: async () => new Response(JSON.stringify({ ok: true }), { status: 202 })
    }),
    (error) => error.message === 'messaging_provider_invalid_response' && error.outcomeUnknown === true
  );
  await assert.rejects(
    getMessageStatus('SM123', {
      fetchImpl: async () => new Response(JSON.stringify({
        messageId: 'SM123',
        channel: 'sms',
        status: 'mystery'
      }), { status: 200 })
    }),
    (error) => error.message === 'messaging_provider_invalid_response'
  );
});

test('delivery status requests have a bounded timeout', async () => {
  await assert.rejects(
    getMessageStatus('SM123', {
      timeoutMs: 5,
      fetchImpl: (_url, { signal }) => new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => reject(signal.reason), { once: true });
      })
    }),
    (error) => error.name === 'AbortError'
  );
});

test('message review requires a valid recipient number and displays provider status instead of simulated success', () => {
  const missingNumber = renderMessageReviewScreen({
    lang: 'en',
    draft: { recipient: 'Daughter', message: 'I will be home soon.' },
    isEditing: false,
    isSent: false
  });
  assert.match(missingNumber.html, /international phone number/);
  assert.match(missingNumber.html, /disabled/);
  assert.doesNotMatch(missingNumber.html, /Simulated Preview/);
  assert.match(missingNumber.html, /recipient has opted in/);

  const consented = renderMessageReviewScreen({
    lang: 'en',
    draft: {
      recipient: 'Daughter',
      recipientPhone: ALLOWED_NUMBER,
      channel: 'sms',
      message: 'I will be home soon.'
    },
    isEditing: false,
    isSent: false,
    recipientConsentConfirmed: true
  });
  assert.doesNotMatch(consented.html, /id="yes-send-btn"[^>]*disabled/);

  const accepted = renderMessageReviewScreen({
    lang: 'en',
    draft: {
      recipient: 'Daughter',
      recipientPhone: ALLOWED_NUMBER,
      channel: 'sms',
      message: 'I will be home soon.'
    },
    isEditing: false,
    isSent: true,
    messageStatus: 'pending'
  });
  assert.match(accepted.html, /accepted by provider/);
  assert.match(accepted.html, /waiting for provider update/);
  assert.match(accepted.html, /does not guarantee delivery/);

  const failed = renderMessageReviewScreen({
    lang: 'en',
    draft: {
      recipient: 'Daughter',
      recipientPhone: ALLOWED_NUMBER,
      channel: 'sms',
      message: 'I will be home soon.'
    },
    isEditing: false,
    isSent: true,
    messageStatus: 'failed'
  });
  assert.match(failed.html, /Message was not delivered/);
  assert.match(failed.html, /provider reports that your message/);

  const uncertain = renderMessageReviewScreen({
    lang: 'en',
    draft: {
      recipient: 'Daughter',
      recipientPhone: ALLOWED_NUMBER,
      channel: 'sms',
      message: 'I will be home soon.'
    },
    isEditing: false,
    isSent: false,
    messageOutcomeUnknown: true,
    messageError: 'The provider response was unclear.'
  });
  assert.match(uncertain.html, /To avoid a duplicate/);
  assert.match(uncertain.html, /id="yes-send-btn"[^>]*disabled/);
  assert.match(uncertain.html, /id="edit-msg-btn"[^>]*disabled/);
});
