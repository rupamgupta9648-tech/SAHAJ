export const DEFAULT_PREFERENCES = Object.freeze({
  language: 'en',
  personalizationEnabled: false,
  responseStyle: 'concise',
  voiceURI: '',
  speechRate: 0.98,
  speechPitch: 1,
  timeFormat: '12h',
  dateFormat: 'locale',
  reminderNotifications: true,
  spokenReminderAlerts: true
});

const LANGUAGES = ['en', 'hi', 'hinglish'];
const RESPONSE_STYLES = ['concise', 'friendly'];
const TIME_FORMATS = ['12h', '24h'];
const DATE_FORMATS = ['locale', 'DMY', 'MDY', 'YMD'];

export function normalizePreferences(value = {}, fallbackLanguage = DEFAULT_PREFERENCES.language) {
  const source = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  const language = LANGUAGES.includes(source.language)
    ? source.language
    : LANGUAGES.includes(fallbackLanguage) ? fallbackLanguage : DEFAULT_PREFERENCES.language;
  const speechRate = Number(source.speechRate);
  const speechPitch = Number(source.speechPitch);

  return {
    language,
    personalizationEnabled: source.personalizationEnabled === true,
    responseStyle: RESPONSE_STYLES.includes(source.responseStyle)
      ? source.responseStyle
      : DEFAULT_PREFERENCES.responseStyle,
    voiceURI: typeof source.voiceURI === 'string' ? source.voiceURI.slice(0, 256) : '',
    speechRate: Number.isFinite(speechRate) ? Math.min(1.2, Math.max(0.7, speechRate)) : DEFAULT_PREFERENCES.speechRate,
    speechPitch: Number.isFinite(speechPitch) ? Math.min(1.5, Math.max(0.5, speechPitch)) : DEFAULT_PREFERENCES.speechPitch,
    timeFormat: TIME_FORMATS.includes(source.timeFormat) ? source.timeFormat : DEFAULT_PREFERENCES.timeFormat,
    dateFormat: DATE_FORMATS.includes(source.dateFormat) ? source.dateFormat : DEFAULT_PREFERENCES.dateFormat,
    reminderNotifications: typeof source.reminderNotifications === 'boolean'
      ? source.reminderNotifications
      : DEFAULT_PREFERENCES.reminderNotifications,
    spokenReminderAlerts: typeof source.spokenReminderAlerts === 'boolean'
      ? source.spokenReminderAlerts
      : DEFAULT_PREFERENCES.spokenReminderAlerts
  };
}
