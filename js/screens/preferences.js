import { LANGUAGES, t } from '../i18n.js';
import { icons } from '../icons.js';
import { escapeHTML } from '../utils.js';
import { isTTSSupported } from '../speech.js';

export function renderPreferencesScreen({
  lang,
  preferences,
  voices = [],
  onSave,
  onReset,
  onClearConversation,
  onClearReminderHistory,
  onBack
}) {
  const languageOptions = LANGUAGES.map((language) => `
    <option value="${language.id}" ${preferences.language === language.id ? 'selected' : ''}>
      ${escapeHTML(language.shortLabel || language.title)}
    </option>
  `).join('');
  const voiceOptions = [
    `<option value="">${escapeHTML(t(lang, 'preferencesDefaultVoice'))}</option>`,
    ...voices.map((voice) => `
      <option value="${escapeHTML(voice.voiceURI)}" ${preferences.voiceURI === voice.voiceURI ? 'selected' : ''}>
        ${escapeHTML(voice.name)} (${escapeHTML(voice.lang)})
      </option>
    `)
  ].join('');

  return {
    html: `
      <section class="screen-container preferences-screen" aria-labelledby="preferences-heading">
        <div class="screen-top-bar">
          <button type="button" class="btn-back" id="preferences-back-btn">
            ${icons.arrowLeft}<span>${escapeHTML(t(lang, 'back'))}</span>
          </button>
        </div>
        <header class="screen-header-block">
          <h1 id="preferences-heading" class="heading-display">${escapeHTML(t(lang, 'preferencesHeading'))}</h1>
          <p class="text-body text-support">${escapeHTML(t(lang, 'preferencesSupport'))}</p>
        </header>

        <form class="surface-card preferences-form" id="preferences-form">
          <div class="form-field">
            <label for="preferences-language" class="form-label">${escapeHTML(t(lang, 'preferencesLanguage'))}</label>
            <select id="preferences-language" name="language" class="form-select">${languageOptions}</select>
          </div>

          <div class="form-field">
            <label for="preferences-response-style" class="form-label">${escapeHTML(t(lang, 'preferencesResponseStyle'))}</label>
            <select id="preferences-response-style" name="responseStyle" class="form-select">
              <option value="concise" ${preferences.responseStyle === 'concise' ? 'selected' : ''}>${escapeHTML(t(lang, 'preferencesConcise'))}</option>
              <option value="friendly" ${preferences.responseStyle === 'friendly' ? 'selected' : ''}>${escapeHTML(t(lang, 'preferencesFriendly'))}</option>
            </select>
          </div>

          <label class="preference-toggle" for="preferences-personalization">
            <input id="preferences-personalization" name="personalizationEnabled" type="checkbox" ${preferences.personalizationEnabled ? 'checked' : ''}>
            <span>${escapeHTML(t(lang, 'preferencesPersonalization'))}</span>
          </label>
          <p class="text-support">${escapeHTML(t(lang, 'preferencesPersonalizationSupport'))}</p>

          <fieldset class="preferences-fieldset">
            <legend class="form-label">${escapeHTML(t(lang, 'preferencesSpeechHeading'))}</legend>
            <div class="form-field">
              <label for="preferences-voice" class="form-label">${escapeHTML(t(lang, 'preferencesVoice'))}</label>
              <select id="preferences-voice" name="voiceURI" class="form-select" ${!isTTSSupported() ? 'disabled' : ''}>
                ${voiceOptions}
              </select>
            </div>
            <div class="preferences-control-grid">
              <div class="form-field">
                <label for="preferences-rate" class="form-label">${escapeHTML(t(lang, 'preferencesSpeechRate'))}</label>
                <select id="preferences-rate" name="speechRate" class="form-select">
                  <option value="0.82" ${preferences.speechRate < 0.9 ? 'selected' : ''}>${escapeHTML(t(lang, 'speedSlow'))}</option>
                  <option value="0.98" ${preferences.speechRate >= 0.9 && preferences.speechRate < 1.1 ? 'selected' : ''}>${escapeHTML(t(lang, 'speedNormal'))}</option>
                  <option value="1.15" ${preferences.speechRate >= 1.1 ? 'selected' : ''}>${escapeHTML(t(lang, 'preferencesSpeechFast'))}</option>
                </select>
              </div>
              <div class="form-field">
                <label for="preferences-pitch" class="form-label">${escapeHTML(t(lang, 'preferencesSpeechPitch'))}</label>
                <select id="preferences-pitch" name="speechPitch" class="form-select">
                  <option value="0.8" ${preferences.speechPitch < 0.9 ? 'selected' : ''}>${escapeHTML(t(lang, 'preferencesPitchLow'))}</option>
                  <option value="1" ${preferences.speechPitch >= 0.9 && preferences.speechPitch < 1.1 ? 'selected' : ''}>${escapeHTML(t(lang, 'preferencesPitchNormal'))}</option>
                  <option value="1.2" ${preferences.speechPitch >= 1.1 ? 'selected' : ''}>${escapeHTML(t(lang, 'preferencesPitchHigh'))}</option>
                </select>
              </div>
            </div>
            <p class="text-support">${escapeHTML(t(lang, 'preferencesVoiceSupport'))}</p>
          </fieldset>

          <fieldset class="preferences-fieldset">
            <legend class="form-label">${escapeHTML(t(lang, 'preferencesFormatHeading'))}</legend>
            <div class="preferences-control-grid">
              <div class="form-field">
                <label for="preferences-time-format" class="form-label">${escapeHTML(t(lang, 'preferencesTimeFormat'))}</label>
                <select id="preferences-time-format" name="timeFormat" class="form-select">
                  <option value="12h" ${preferences.timeFormat === '12h' ? 'selected' : ''}>${escapeHTML(t(lang, 'preferencesTime12'))}</option>
                  <option value="24h" ${preferences.timeFormat === '24h' ? 'selected' : ''}>${escapeHTML(t(lang, 'preferencesTime24'))}</option>
                </select>
              </div>
              <div class="form-field">
                <label for="preferences-date-format" class="form-label">${escapeHTML(t(lang, 'preferencesDateFormat'))}</label>
                <select id="preferences-date-format" name="dateFormat" class="form-select">
                  <option value="locale" ${preferences.dateFormat === 'locale' ? 'selected' : ''}>${escapeHTML(t(lang, 'preferencesDateLocale'))}</option>
                  <option value="DMY" ${preferences.dateFormat === 'DMY' ? 'selected' : ''}>${escapeHTML(t(lang, 'preferencesDateDMY'))}</option>
                  <option value="MDY" ${preferences.dateFormat === 'MDY' ? 'selected' : ''}>${escapeHTML(t(lang, 'preferencesDateMDY'))}</option>
                  <option value="YMD" ${preferences.dateFormat === 'YMD' ? 'selected' : ''}>${escapeHTML(t(lang, 'preferencesDateYMD'))}</option>
                </select>
              </div>
            </div>
          </fieldset>

          <fieldset class="preferences-fieldset">
            <legend class="form-label">${escapeHTML(t(lang, 'preferencesReminderHeading'))}</legend>
            <label class="preference-toggle" for="preferences-reminders">
              <input id="preferences-reminders" name="reminderNotifications" type="checkbox" ${preferences.reminderNotifications ? 'checked' : ''}>
              <span>${escapeHTML(t(lang, 'preferencesReminderNotifications'))}</span>
            </label>
            <label class="preference-toggle" for="preferences-spoken-alerts">
              <input id="preferences-spoken-alerts" name="spokenReminderAlerts" type="checkbox" ${preferences.spokenReminderAlerts ? 'checked' : ''}>
              <span>${escapeHTML(t(lang, 'preferencesSpokenAlerts'))}</span>
            </label>
            <p class="text-support">${escapeHTML(t(lang, 'preferencesReminderSupport'))}</p>
          </fieldset>

          <fieldset class="preferences-fieldset privacy-controls">
            <legend class="form-label">${escapeHTML(t(lang, 'preferencesPrivacyHeading'))}</legend>
            <p class="text-support">${escapeHTML(t(lang, 'preferencesPrivacyExplanation'))}</p>
            <p class="text-support">${escapeHTML(t(lang, 'preferencesRetentionExplanation'))}</p>
            <div class="preferences-actions">
              <button type="button" class="btn btn-secondary" id="clear-conversation-btn">${escapeHTML(t(lang, 'preferencesClearConversation'))}</button>
              <button type="button" class="btn btn-danger-outline" id="clear-reminder-history-btn">${escapeHTML(t(lang, 'preferencesClearReminderHistory'))}</button>
            </div>
          </fieldset>

          <p class="notice-box info" role="note">${icons.info}<span>${escapeHTML(t(lang, 'preferencesLocalNote'))}</span></p>
          <div class="preferences-actions">
            <button type="submit" class="btn btn-primary">${escapeHTML(t(lang, 'save'))}</button>
            <button type="button" id="preferences-reset-btn" class="btn btn-secondary">${escapeHTML(t(lang, 'preferencesReset'))}</button>
          </div>
        </form>
      </section>
    `,
    mount(container) {
      container.querySelector('#preferences-back-btn')?.addEventListener('click', onBack);
      container.querySelector('#preferences-form')?.addEventListener('submit', (event) => {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        const values = Object.fromEntries(formData.entries());
        onSave({
          ...values,
          speechRate: Number(values.speechRate),
          speechPitch: Number(values.speechPitch),
          reminderNotifications: container.querySelector('#preferences-reminders').checked,
          spokenReminderAlerts: container.querySelector('#preferences-spoken-alerts').checked,
          personalizationEnabled: container.querySelector('#preferences-personalization').checked
        });
      });
      container.querySelector('#preferences-reset-btn')?.addEventListener('click', onReset);
      container.querySelector('#clear-conversation-btn')?.addEventListener('click', onClearConversation);
      container.querySelector('#clear-reminder-history-btn')?.addEventListener('click', onClearReminderHistory);
    }
  };
}
