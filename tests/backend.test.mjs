import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createApp, validateChatRequest } from '../server/app.js';
import { createOpenAIProvider } from '../server/aiProvider.mjs';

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

const requestBody = {
  text: 'Change that reminder to 6 PM',
  language: 'en',
  now: '2026-11-30T12:00:00.000Z',
  context: { hasLastReminder: true, lastOperation: 'create', hasReminderDraft: false }
};

test('validates AI chat input and keeps conversational context minimal', () => {
  assert.equal(validateChatRequest(requestBody).valid, true);
  assert.deepEqual(validateChatRequest({
    ...requestBody,
    preferences: { responseStyle: 'friendly', timeFormat: '24h', dateFormat: 'DMY' }
  }).value.preferences, { responseStyle: 'friendly', timeFormat: '24h', dateFormat: 'DMY' });
  assert.equal(validateChatRequest({
    ...requestBody,
    context: undefined,
    preferences: { responseStyle: 'untrusted' }
  }).valid, false);
  assert.deepEqual(validateChatRequest({
    ...requestBody,
    context: undefined,
    preferences: { responseStyle: 'friendly' }
  }).value.preferences, { responseStyle: 'friendly' });
  assert.equal(validateChatRequest({ ...requestBody, text: '  ' }).valid, false);
  assert.equal(validateChatRequest({ ...requestBody, language: 'fr' }).valid, false);
  assert.equal(
    validateChatRequest({ ...requestBody, context: { reminderTitle: 'Private data' } }).valid,
    false
  );
  assert.equal(
    validateChatRequest({ ...requestBody, preferences: { reminderTitle: 'Private data' } }).valid,
    false
  );
  assert.equal(
    validateChatRequest({ ...requestBody, preferences: { timeFormat: 'guess' } }).valid,
    false
  );
});

test('health endpoint reports configured status without exposing secrets', async () => {
  const app = createApp({
    provider: { isConfigured: () => false, classifyIntent: async () => null }
  });
  await withServer(app, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/health`);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      status: 'ok',
      aiConfigured: false,
      messagingConfigured: false
    });
  });
});

test('AI endpoint validates requests and returns normalized provider results', async () => {
  let received;
  const app = createApp({
    provider: {
      isConfigured: () => true,
      classifyIntent: async (input) => {
        received = input;
        return {
          intent: 'set_date_time',
          action: 'set_date_time',
          taskDescription: '',
          title: '',
          date: null,
          time: '18:00',
          reminderId: null,
          confidence: 0.94,
          missingInformation: [],
          recipient: '',
          message: '',
          text: '',
          targetLang: null,
          reply: ''
        };
      }
    }
  });

  await withServer(app, async (baseUrl) => {
    const invalid = await fetch(`${baseUrl}/api/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...requestBody, language: 'unsupported' })
    });
    assert.equal(invalid.status, 400);

    const response = await fetch(`${baseUrl}/api/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(requestBody)
    });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      intent: 'set_date_time',
      action: 'set_date_time',
      taskDescription: '',
      title: '',
      date: null,
      time: '18:00',
      reminderId: null,
      confidence: 0.94,
      missingInformation: [],
      recipient: '',
      message: '',
      text: '',
      targetLang: null,
      reply: ''
    });
    assert.equal(received.text, requestBody.text);
    assert.deepEqual(received.context, requestBody.context);
  });
});

test('AI endpoint returns safe errors for missing configuration and provider failures', async () => {
  const missingKeyApp = createApp({
    provider: { isConfigured: () => false, classifyIntent: async () => null }
  });
  await withServer(missingKeyApp, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(requestBody)
    });
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), { error: 'ai_not_configured' });
  });

  const timeoutApp = createApp({
    provider: {
      isConfigured: () => true,
      classifyIntent: async () => {
        const error = new Error('timeout');
        error.name = 'APIConnectionTimeoutError';
        throw error;
      }
    }
  });
  await withServer(timeoutApp, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(requestBody)
    });
    assert.equal(response.status, 504);
    assert.deepEqual(await response.json(), { error: 'ai_provider_timeout' });
  });
});

test('AI endpoint converts provider rate limits and invalid output to safe errors', async () => {
  const rateLimitedApp = createApp({
    provider: {
      isConfigured: () => true,
      classifyIntent: async () => {
        const error = new Error('provider rate limit detail');
        error.name = 'RateLimitError';
        error.status = 429;
        throw error;
      }
    }
  });
  await withServer(rateLimitedApp, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(requestBody)
    });
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), { error: 'ai_provider_rate_limited' });
  });

  const invalidOutputApp = createApp({
    provider: { isConfigured: () => true, classifyIntent: async () => null }
  });
  await withServer(invalidOutputApp, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(requestBody)
    });
    assert.equal(response.status, 502);
    assert.deepEqual(await response.json(), { error: 'invalid_ai_response' });
  });
});

test('request body limit rejects oversized JSON', async () => {
  const app = createApp({
    provider: { isConfigured: () => true, classifyIntent: async () => null }
  });
  await withServer(app, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...requestBody, text: 'a'.repeat(20_000) })
    });
    assert.equal(response.status, 413);
    assert.deepEqual(await response.json(), { error: 'request_too_large' });
  });
});

test('AI endpoint enforces the configured per-IP rate limit', async () => {
  const app = createApp({
    provider: {
      isConfigured: () => true,
      classifyIntent: async () => ({
        intent: 'unknown',
        action: 'unknown',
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
        reply: ''
      })
    },
    rateLimitMax: 1,
    rateLimitWindowMs: 60_000
  });
  await withServer(app, async (baseUrl) => {
    const post = () => fetch(`${baseUrl}/api/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(requestBody)
    });
    assert.equal((await post()).status, 200);
    const limited = await post();
    assert.equal(limited.status, 429);
    assert.deepEqual(await limited.json(), { error: 'rate_limited' });
  });
});

test('OpenAI provider uses the Responses API and validates structured intent data', async () => {
  let request;
  const provider = createOpenAIProvider({
    apiKey: 'test-key',
    model: 'gpt-6-luna',
    client: {
      responses: {
        create: async (params) => {
          request = params;
          return {
            status: 'completed',
            output_text: JSON.stringify({
              intent: 'list_reminders',
              action: 'list',
              taskDescription: '',
              title: '',
              date: '2026-12-01',
              time: null,
              reminderId: null,
              confidence: 0.99,
              missingInformation: [],
              recipient: '',
              message: '',
              text: '',
              targetLang: null,
              reply: ''
            })
          };
        }
      }
    }
  });
  const result = await provider.classifyIntent({
    text: 'What reminders do I have tomorrow?',
    language: 'en',
    now: requestBody.now,
    context: requestBody.context,
    preferences: { responseStyle: 'friendly', timeFormat: '24h', dateFormat: 'DMY' }
  });
  assert.equal(request.model, 'gpt-6-luna');
  assert.equal(request.text.format.type, 'json_schema');
  assert.equal(request.store, false);
  const promptRequest = JSON.parse(request.input[1].content);
  assert.deepEqual(promptRequest.preferences, {
    responseStyle: 'friendly',
    timeFormat: '24h',
    dateFormat: 'DMY'
  });
  assert.match(request.input[0].content, /selected language is an explicit user preference/);
  assert.match(request.input[0].content, /Never invent reminder records or personal details/);
  assert.equal(result.intent, 'list_reminders');
  assert.equal(result.date, '2026-12-01');
});

test('CORS does not grant an unconfigured origin', async () => {
  const app = createApp({
    provider: { isConfigured: () => false, classifyIntent: async () => null },
    allowedOrigins: ['https://sahaj.example']
  });
  await withServer(app, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/health`, {
      headers: { Origin: 'https://unexpected.example' }
    });
    assert.equal(response.headers.get('access-control-allow-origin'), null);
  });
});
