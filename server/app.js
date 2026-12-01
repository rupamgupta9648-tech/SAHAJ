import cors from 'cors';
import express from 'express';
import { rateLimit } from 'express-rate-limit';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createOpenAIProvider,
  InvalidAIResponseError,
  normalizeIntentResponse
} from './aiProvider.mjs';
import { createMessagingService } from './messagingService.mjs';
import { createMessagingRouter } from './messagingRoutes.mjs';
import { createMessagingAssistant } from './messagingAssistant.mjs';
import { createTwilioMessagingProvider } from './twilioMessagingProvider.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LANGUAGES = new Set(['en', 'hi', 'hinglish']);
const CONTEXT_FIELDS = new Set([
  'hasLastReminder',
  'lastOperation',
  'hasReminderDraft',
  'hasPendingClarification'
]);
const PREFERENCE_FIELDS = new Set(['responseStyle', 'timeFormat', 'dateFormat']);

export function validateChatRequest(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { valid: false, error: 'invalid_request' };
  }
  if (typeof body.text !== 'string' || !body.text.trim() || body.text.trim().length > 1000) {
    return { valid: false, error: 'invalid_text' };
  }
  if (!LANGUAGES.has(body.language)) {
    return { valid: false, error: 'invalid_language' };
  }
  if (typeof body.now !== 'string' || Number.isNaN(Date.parse(body.now))) {
    return { valid: false, error: 'invalid_now' };
  }
  if (body.context !== undefined) {
    if (!body.context || typeof body.context !== 'object' || Array.isArray(body.context)) {
      return { valid: false, error: 'invalid_context' };
    }
    if (body.preferences !== undefined) {
      if (!body.preferences || typeof body.preferences !== 'object' || Array.isArray(body.preferences)) {
        return { valid: false, error: 'invalid_preferences' };
      }
      if (Object.keys(body.preferences).some((key) => !PREFERENCE_FIELDS.has(key))) {
        return { valid: false, error: 'invalid_preferences' };
      }
      if (body.preferences.responseStyle !== undefined &&
          !['concise', 'friendly'].includes(body.preferences.responseStyle)) {
        return { valid: false, error: 'invalid_preferences' };
      }
      if (body.preferences.timeFormat !== undefined &&
          !['12h', '24h'].includes(body.preferences.timeFormat)) {
        return { valid: false, error: 'invalid_preferences' };
      }
      if (body.preferences.dateFormat !== undefined &&
          !['locale', 'DMY', 'MDY', 'YMD'].includes(body.preferences.dateFormat)) {
        return { valid: false, error: 'invalid_preferences' };
      }
    }
    if (Object.keys(body.context).some((key) => !CONTEXT_FIELDS.has(key))) {
      return { valid: false, error: 'invalid_context' };
    }
    for (const key of ['hasLastReminder', 'hasReminderDraft', 'hasPendingClarification']) {
      if (body.context[key] !== undefined && typeof body.context[key] !== 'boolean') {
        return { valid: false, error: 'invalid_context' };
      }
    }
    if (
      body.context.lastOperation !== undefined &&
      ![null, 'create', 'update', 'delete'].includes(body.context.lastOperation)
    ) {
      return { valid: false, error: 'invalid_context' };
    }
  }
  return {
    valid: true,
    value: {
      text: body.text.trim(),
      language: body.language,
      now: new Date(body.now).toISOString(),
      context: body.context || {},
      preferences: body.preferences || {}
    }
  };
}

function getAllowedOrigins(value = process.env.CORS_ORIGINS) {
  return (value || 'http://localhost:8080,http://127.0.0.1:8080')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}

export function createApp({
  provider = createOpenAIProvider(),
  allowedOrigins = getAllowedOrigins(),
  rateLimitMax = Number(process.env.AI_RATE_LIMIT_MAX || 30),
  rateLimitWindowMs = Number(process.env.AI_RATE_LIMIT_WINDOW_MS || 15 * 60 * 1000),
  messagingProvider = createTwilioMessagingProvider(),
  messagingService = createMessagingService({ provider: messagingProvider }),
  messageSendRateLimitMax = Number(process.env.MESSAGE_SEND_RATE_LIMIT_MAX || 5),
  messageGlobalRateLimitMax = Number(process.env.MESSAGE_SEND_GLOBAL_RATE_LIMIT_MAX || 20),
  messagingAssistant = createMessagingAssistant({ aiProvider: provider })
} = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.use(cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        callback(null, false);
      }
    },
    methods: ['GET', 'POST'],
    allowedHeaders: ['Content-Type', 'Idempotency-Key'],
    maxAge: 600
  }));
  app.use(express.json({ limit: '16kb', strict: true }));
  app.use(express.urlencoded({ extended: false, limit: '16kb', parameterLimit: 40 }));

  app.get('/api/health', (_request, response) => {
    response.set('Cache-Control', 'no-store');
    response.json({
      status: 'ok',
      aiConfigured: provider.isConfigured(),
      messagingConfigured: ['sms', 'whatsapp'].some((channel) => messagingService.isConfigured(channel))
    });
  });

  const aiLimiter = rateLimit({
    windowMs: rateLimitWindowMs,
    limit: rateLimitMax,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_request, response) => {
      response.status(429).json({ error: 'rate_limited' });
    }
  });

  app.post('/api/ai/chat', aiLimiter, async (request, response) => {
    const validation = validateChatRequest(request.body);
    if (!validation.valid) {
      response.status(400).json({ error: validation.error });
      return;
    }
    if (!provider.isConfigured()) {
      response.status(503).json({ error: 'ai_not_configured' });
      return;
    }

    try {
      const result = normalizeIntentResponse(await provider.classifyIntent(validation.value));
      if (!result) {
        response.status(502).json({ error: 'invalid_ai_response' });
        return;
      }
      response.set('Cache-Control', 'no-store');
      response.json(result);
    } catch (error) {
      if (error instanceof InvalidAIResponseError) {
        response.status(502).json({ error: 'invalid_ai_response' });
        return;
      }
      if (error?.name === 'APIConnectionTimeoutError') {
        response.status(504).json({ error: 'ai_provider_timeout' });
        return;
      }
      if (error?.name === 'RateLimitError' || error?.status === 429) {
        const retryAfter = error?.headers?.['retry-after'];
        if (retryAfter) response.set('Retry-After', retryAfter);
        response.status(503).json({ error: 'ai_provider_rate_limited' });
        return;
      }
      response.status(502).json({ error: 'ai_provider_unavailable' });
    }
  });

  app.use('/api/messages', createMessagingRouter({
    service: messagingService,
    provider: messagingProvider,
    assistant: messagingAssistant,
    sendRateLimitMax: messageSendRateLimitMax,
    globalSendRateLimitMax: messageGlobalRateLimitMax,
    rateLimitWindowMs
  }));

  app.get('/', (_request, response) => response.sendFile(path.join(ROOT, 'index.html')));
  for (const directory of ['assets', 'styles', 'js']) {
    app.use(`/${directory}`, express.static(path.join(ROOT, directory), { dotfiles: 'deny' }));
  }

  app.use((error, _request, response, _next) => {
    if (error?.type === 'entity.too.large') {
      response.status(413).json({ error: 'request_too_large' });
      return;
    }
    if (error instanceof SyntaxError && 'body' in error) {
      response.status(400).json({ error: 'invalid_json' });
      return;
    }
    response.status(500).json({ error: 'internal_error' });
  });

  return app;
}
