import express from 'express';
import twilio from 'twilio';
import { rateLimit } from 'express-rate-limit';
import { isE164, normalizeMessageStatus } from './messagingService.mjs';

function isTwilioMessageSid(value) {
  return typeof value === 'string' && /^SM[0-9a-f]{32}$/i.test(value);
}

function getTwilioNumber(value) {
  const number = typeof value === 'string' ? value.replace(/^whatsapp:/, '') : '';
  return isE164(number) ? number : null;
}

function guessLanguage(text) {
  if (/[\u0900-\u097f]/u.test(text)) return 'hi';
  if (/\b(mera|meri|mujhe|karna|karo|hai|bhejo|reminder|yaad)\b/i.test(text)) {
    return 'hinglish';
  }
  return 'en';
}

function fallbackReply(language) {
  if (language === 'hi') return 'आपका संदेश मिल गया। कृपया रिमाइंडर के लिए SAHAJ ऐप खोलें।';
  if (language === 'hinglish') return 'Aapka message mil gaya. Reminders ke liye SAHAJ app kholein.';
  return 'Your message was received. Please open the SAHAJ app for reminders.';
}

function twimlResponse(reply) {
  const xml = new twilio.twiml.MessagingResponse();
  if (reply) xml.message(reply);
  return xml.toString();
}

export function createMessagingRouter({
  service,
  provider,
  aiProvider,
  assistant,
  sendRateLimitMax = Number(process.env.MESSAGE_SEND_RATE_LIMIT_MAX || 5),
  globalSendRateLimitMax = Number(process.env.MESSAGE_SEND_GLOBAL_RATE_LIMIT_MAX || 20),
  rateLimitWindowMs = Number(process.env.MESSAGE_RATE_LIMIT_WINDOW_MS || 60 * 60 * 1000)
}) {
  const router = express.Router();
  const globalSendLimiter = rateLimit({
    windowMs: rateLimitWindowMs,
    limit: globalSendRateLimitMax,
    keyGenerator: () => 'all-sends',
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_request, response) => response.status(429).json({ error: 'rate_limited' })
  });
  const sendLimiter = rateLimit({
    windowMs: rateLimitWindowMs,
    limit: sendRateLimitMax,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_request, response) => response.status(429).json({ error: 'rate_limited' })
  });
  const webhookLimiter = rateLimit({
    windowMs: rateLimitWindowMs,
    limit: 120,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_request, response) => response.status(429).send('rate_limited')
  });

  router.post('/send', globalSendLimiter, sendLimiter, async (request, response) => {
    const result = await service.send({
      recipient: request.body?.recipient,
      message: request.body?.message,
      channel: request.body?.channel,
      idempotencyKey: request.get('Idempotency-Key')
    });
    if (!result.ok) {
      response.status(result.statusCode).json({
        error: result.error,
        ...(result.retryable ? { retryable: true } : {})
      });
      return;
    }
    response.set('Cache-Control', 'no-store');
    response.status(202).json(result.value);
  });

  router.get('/:messageId', (request, response) => {
    const status = service.getStatus(request.params.messageId);
    if (!status) {
      response.status(404).json({ error: 'message_not_found' });
      return;
    }
    response.set('Cache-Control', 'no-store');
    response.json(status);
  });

  const validateWebhook = (request, response, next) => {
    if (!provider.isWebhookConfigured()) {
      response.status(503).send('webhook_not_configured');
      return;
    }
    const url = provider.getWebhookUrl(request.originalUrl);
    const valid = provider.validateWebhook(
      request.get('X-Twilio-Signature'),
      url,
      request.body || {}
    );
    if (!valid) {
      response.status(403).send('invalid_signature');
      return;
    }
    next();
  };

  router.post('/webhooks/twilio/status', webhookLimiter, validateWebhook, (request, response) => {
    const { MessageSid, MessageStatus } = request.body || {};
    if (!isTwilioMessageSid(MessageSid) || !normalizeMessageStatus(MessageStatus)) {
      response.status(400).send('invalid_status');
      return;
    }
    service.updateStatus(MessageSid, MessageStatus);
    response.status(204).end();
  });

  router.post('/webhooks/twilio/incoming', webhookLimiter, validateWebhook, async (request, response) => {
    const { From, To, Body, MessageSid } = request.body || {};
    const sender = getTwilioNumber(From);
    const recipient = getTwilioNumber(To);
    if (!sender || !recipient || typeof Body !== 'string' || !Body.trim() ||
        Body.length > 1600 || !isTwilioMessageSid(MessageSid)) {
      response.status(400).send('invalid_message');
      return;
    }
    if (!service.isRecipientAllowed(sender)) {
      response.type('text/xml').send(twimlResponse(''));
      return;
    }
    if (!service.claimInbound(MessageSid)) {
      response.type('text/xml').send(twimlResponse(''));
      return;
    }

    const language = guessLanguage(Body);
    try {
      const result = assistant
        ? await assistant.handleMessage({ sender, text: Body.trim(), language })
        : { reply: fallbackReply(language) };
      service.completeInbound(MessageSid);
      response.type('text/xml').send(twimlResponse(result.reply));
    } catch (error) {
      service.releaseInbound(MessageSid);
      console.error('Inbound message processing failed:', error?.name || 'Error');
      response.status(503).send('temporary_processing_error');
    }
  });

  return router;
}
