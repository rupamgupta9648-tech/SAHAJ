import twilio from 'twilio';
import { getTwilioConfiguration } from './messagingService.mjs';

export function createTwilioMessagingProvider({
  env = process.env,
  client: injectedClient
} = {}) {
  const config = getTwilioConfiguration(env);
  const configured = Boolean(config.accountSid && config.authToken);
  const client = injectedClient || (
    configured
      ? twilio(config.accountSid, config.authToken, {
        timeout: Number(env.TWILIO_REQUEST_TIMEOUT_MS) || 10_000,
        autoRetry: false
      })
      : null
  );

  return {
    isConfigured(channel) {
      if (!client || !config.publicBaseUrl) return false;
      if (channel === 'sms') return Boolean(config.smsFrom);
      if (channel === 'whatsapp') return Boolean(config.whatsappFrom);
      return false;
    },
    async send({ recipient, channel, message }) {
      const sender = channel === 'whatsapp' ? config.whatsappFrom : config.smsFrom;
      const to = channel === 'whatsapp' ? `whatsapp:${recipient}` : recipient;
      const from = channel === 'whatsapp' && !sender.startsWith('whatsapp:')
        ? `whatsapp:${sender}`
        : sender;
      const options = { to, from, body: message };
      if (config.publicBaseUrl) {
        options.statusCallback = `${config.publicBaseUrl}/api/messages/webhooks/twilio/status`;
      }
      const result = await client.messages.create(options);
      return { id: result.sid, status: result.status };
    },
    validateWebhook(signature, url, params) {
      if (!config.authToken || !config.publicBaseUrl || !signature) return false;
      try {
        return twilio.validateRequest(config.authToken, signature, url, params);
      } catch {
        return false;
      }
    },
    getWebhookUrl(pathAndQuery) {
      return config.publicBaseUrl ? `${config.publicBaseUrl}${pathAndQuery}` : '';
    },
    isWebhookConfigured() {
      return config.webhookReady;
    }
  };
}
