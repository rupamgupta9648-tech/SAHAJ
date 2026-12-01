import { LANGUAGES, getLangMeta, t } from './i18n.js';
import { icons } from './icons.js';
import {
  buildReminderDashboard,
  findDueReminders,
  store,
  validateReminderInput
} from './store.js';
import {
  escapeHTML,
  formatFriendlyDate,
  formatTime,
  getReminderValidationMessage,
  getTodayISO
} from './utils.js';
import {
  getSpeechRecognitionErrorType,
  isSpeechRecognitionSupported,
  speechPlayer,
  voiceRecognizer
} from './speech.js';
import { parseReminderClarification, recognizeIntent } from './intentParser.js';
import { getMessageStatus, sendMessage } from './messagingClient.js';
import { ConversationManager } from './conversationManager.js';
import {
  createReminderFromDraft,
  deleteReminderFromIntent,
  findReminderMatches,
  updateReminderFromIntent
} from './reminderOperations.js';
import {
  composeContextualResponse,
  composeOperationResponse,
  personalizeResponse,
  presentAssistantResponse
} from './responseComposer.js';

import { renderWelcomeScreen } from './screens/welcome.js';
import { renderLanguageScreen } from './screens/language.js';
import { renderHomeScreen } from './screens/home.js';
import { renderVoiceScreen } from './screens/voice.js';
import { renderMessageReviewScreen } from './screens/messageReview.js';
import { renderReminderReviewScreen } from './screens/reminderReview.js';
import { renderRemindersScreen, renderReminderModal } from './screens/reminders.js';
import { renderReminderHistoryScreen } from './screens/reminderHistory.js';
import { renderPreferencesScreen } from './screens/preferences.js';
import { renderReadAloudScreen } from './screens/readAloud.js';
import { renderHelpScreen } from './screens/help.js';

const VALID_SCREENS = new Set([
  'welcome',
  'language',
  'home',
  'voice',
  'message-review',
  'reminder-review',
  'reminders',
  'history',
  'preferences',
  'read-aloud',
  'help'
]);

const SESSION_KEYS = {
  DRAFT: 'sahaj_session_message_draft',
  REMINDER_DRAFT: 'sahaj_session_reminder_draft',
  READ_ALOUD_TEXT: 'sahaj_session_read_aloud_text'
};

function readSessionJSON(key, fallback = null) {
  try {
    const raw = window.sessionStorage?.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeSessionJSON(key, value) {
  try {
    if (!window.sessionStorage) return;
    if (value === null || value === undefined || value === '') {
      window.sessionStorage.removeItem(key);
    } else {
      window.sessionStorage.setItem(key, JSON.stringify(value));
    }
  } catch {
    // Ignore storage access errors
  }
}

function createMessageIdempotencyKey() {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (character) => {
    const random = Math.floor(Math.random() * 16);
    return (character === 'x' ? random : (random & 0x3) | 0x8).toString(16);
  });
}

function localizedMessageError(lang, error) {
  if (error?.name === 'TypeError' || error?.name === 'AbortError') {
    return t(lang, 'messageErrorOutcomeUnknown');
  }
  const key = error?.message;
  const translations = {
    messaging_not_configured: 'messageErrorNotConfigured',
    recipient_not_allowed: 'messageErrorRecipientNotAllowed',
    recipient_consent_required: 'messageErrorConsentRequired',
    recipient_opted_out: 'messageErrorOptedOut',
    invalid_recipient: 'messageErrorInvalidRecipient',
    invalid_message: 'messageErrorInvalidMessage',
    invalid_channel: 'messageErrorInvalidChannel',
    rate_limited: 'messageErrorRateLimited',
    messaging_provider_rate_limited: 'messageErrorRateLimited',
    messaging_provider_rejected: 'messageErrorProviderRejected',
    message_outcome_unknown: 'messageErrorOutcomeUnknown',
    messaging_provider_unavailable: 'messageErrorOutcomeUnknown',
    messaging_provider_invalid_response: 'messageErrorOutcomeUnknown',
    idempotency_conflict: 'messageErrorDuplicate',
    message_in_progress: 'messageErrorInProgress',
    network_unavailable: 'messageErrorNetwork'
  };
  return t(lang, translations[key] || 'messageErrorGeneric');
}

function pollMessageStatus(messageId, attempt = 0) {
  if (attempt >= 12 || appState.screen !== 'message-review' ||
      appState.messageReview.messageId !== messageId) return;
  clearTimeout(messageStatusPollTimer);
  messageStatusPollTimer = setTimeout(async () => {
    if (appState.screen !== 'message-review' ||
        appState.messageReview.messageId !== messageId) return;
    try {
      const result = await getMessageStatus(messageId);
      if (appState.screen !== 'message-review' ||
          appState.messageReview.messageId !== messageId) return;
      appState.messageReview.messageStatus = result.status;
      render();
      if (result.status === 'pending' || result.status === 'sent') {
        pollMessageStatus(messageId, attempt + 1);
      }
    } catch (error) {
      if (error?.status !== 404 && attempt + 1 < 12) {
        pollMessageStatus(messageId, attempt + 1);
      }
    }
  }, 2000);
}

function parseHashRoute(hash) {
  const cleaned = String(hash || '').replace(/^#\/?/, '').trim();
  if (!cleaned) return null;
  const parts = cleaned.split('/').filter(Boolean);
  const screen = parts[0];
  if (!VALID_SCREENS.has(screen)) return null;
  if (screen === 'help' && parts[1]) {
    try {
      return { screen: 'help', topicId: decodeURIComponent(parts[1]) };
    } catch {
      return { screen: 'help', topicId: null };
    }
  }
  return { screen, topicId: null };
}

function buildHash(screen, topicId = null) {
  if (screen === 'help' && topicId) {
    return `#/help/${encodeURIComponent(topicId)}`;
  }
  return `#/${screen}`;
}

const initialDraft = readSessionJSON(SESSION_KEYS.DRAFT, null);
const initialReminderDraft = readSessionJSON(SESSION_KEYS.REMINDER_DRAFT, null);
const initialReadText = readSessionJSON(SESSION_KEYS.READ_ALOUD_TEXT, '');
let messageStatusPollTimer = null;

const appState = {
  lang: store.getLanguage(),
  preferences: store.getPreferences(),
  screen: store.isOnboarded() ? 'home' : 'welcome',
  previousScreen: 'home',
  conversation: new ConversationManager(),

  // Voice assistant state
  voice: {
    micState: 'idle',
    transcript: '',
    statusText: '',
    errorNotice: '',
    assistantReply: '',
    createdReminder: null,
    reminderDraft: null,
    showFallback: !isSpeechRecognitionSupported(),
    hasProcessedCurrentSession: false
  },

  // Message review state
  messageReview: {
    draft: initialDraft,
    isEditing: false,
    isSent: false,
    isSending: false,
    recipientConsentConfirmed: false,
    messageStatus: null,
    messageError: '',
    messageId: null,
    idempotencyKey: initialDraft?.idempotencyKey || null,
    messageOutcomeUnknown: initialDraft?.messageOutcomeUnknown === true,
    messageRetryable: initialDraft?.messageRetryable === true
  },

  // Reminder review state
  reminderReview: {
    draft: initialReminderDraft,
    isEditing: false,
    isSaved: false,
    validationError: ''
  },

  // Read aloud state
  readAloud: {
    text: typeof initialReadText === 'string' ? initialReadText : '',
    ttsState: 'idle',
    errorNotice: '',
    voices: [],
    selectedVoiceURI: store.getPreferences().voiceURI,
    rate: store.getPreferences().speechRate
  },

  // Help state
  help: {
    selectedTopicId: null,
    isReadingTopic: false
  },
  historyFilters: {
    search: '',
    date: '',
    status: 'all',
    category: 'all',
    sort: 'newest'
  }
};

const headerEl = document.getElementById('app-header');
const mainEl = document.getElementById('main-content');
const navEl = document.getElementById('bottom-nav');
const modalRoot = document.getElementById('modal-root');
const alertRoot = document.getElementById('reminder-alert-root');
const announcerEl = document.getElementById('sr-announcer');
const toastContainer = document.getElementById('toast-container');
const skipLink = document.getElementById('skip-link');

let toastTimer = null;
let processingTimer = null;
let stopFallbackTimer = null;
let voiceSessionToken = 0;
let activeModalClose = null;
let activeAlertClose = null;
let activeAlertReminderId = null;

function announce(message) {
  if (!announcerEl) return;
  announcerEl.textContent = '';
  requestAnimationFrame(() => {
    announcerEl.textContent = message;
  });
}

function showAssistantResponse(type, options = {}) {
  return showAssistantMessage(composeContextualResponse({ type, language: appState.lang, ...options }));
}

function showAssistantMessage(message) {
  const personalized = personalizeResponse(message, {
    language: appState.lang,
    responseStyle: appState.preferences.personalizationEnabled
      ? appState.preferences.responseStyle
      : 'concise'
  });
  presentAssistantResponse(personalized, {
    language: appState.lang,
    onDisplay: (text) => {
      appState.voice.assistantReply = text;
      render();
    },
    speak: (text, { lang }) => speakAssistantResponse(text, lang)
  });
  return message;
}

function speakWithPreferences(text, options = {}) {
  return speechPlayer.speak(text, {
    rate: appState.preferences.speechRate,
    pitch: appState.preferences.speechPitch,
    voiceURI: appState.preferences.voiceURI,
    ...options
  });
}

function speakAssistantResponse(text, lang = appState.lang) {
  return speakWithPreferences(text, {
    lang,
    onError: (errorCode) => {
      if (appState.screen !== 'voice') return;
      appState.voice.errorNotice = t(
        appState.lang,
        errorCode === 'unsupported' ? 'ttsUnsupportedNotice' : 'ttsErrorNotice'
      );
      render();
    }
  });
}

function showToast(message, action = null) {
  clearTimeout(toastTimer);
  if (!toastContainer) return;

  toastContainer.innerHTML = `
    <div class="toast" role="status">
      <span>${escapeHTML(message)}</span>
      ${action ? `<button type="button" id="toast-action-btn" class="btn btn-soft btn-sm" style="min-height:36px;padding:6px 12px;">${escapeHTML(action.label)}</button>` : ''}
    </div>
  `;

  if (action?.onClick) {
    toastContainer.querySelector('#toast-action-btn')?.addEventListener('click', () => {
      action.onClick();
      toastContainer.innerHTML = '';
    });
  }

  toastTimer = setTimeout(() => {
    toastContainer.innerHTML = '';
  }, 5000);
}

function syncDocumentLanguage() {
  const meta = getLangMeta(appState.lang);
  document.documentElement.lang = meta.htmlLang;
  if (skipLink) {
    skipLink.textContent = t(appState.lang, 'skipToMain');
  }
}

function formatAppDate(date, lang = appState.lang) {
  return formatFriendlyDate(date, lang, appState.preferences.dateFormat);
}

function formatAppTime(time) {
  return formatTime(time, appState.preferences.timeFormat);
}

function setLanguage(langId, { notify = false, speakFeedback = false } = {}) {
  const preferences = store.setLanguage(langId);
  if (!preferences) {
    showToast(t(appState.lang, 'preferencesSaveFailed'));
    return;
  }
  appState.lang = langId;
  appState.preferences = preferences;
  appState.readAloud.selectedVoiceURI = appState.preferences.voiceURI;
  syncDocumentLanguage();

  if (notify) {
    const msg = t(langId, 'langChangedToast');
    showToast(msg);
    announce(msg);
  }
  if (speakFeedback) {
    speakAssistantResponse(t(langId, 'langChangedToast'), langId);
  }
}

function renderChrome() {
  const showChrome = !['welcome', 'language'].includes(appState.screen);
  headerEl.hidden = !showChrome;
  navEl.hidden = !showChrome;
  mainEl.classList.toggle('with-chrome', showChrome);

  if (!showChrome) {
    headerEl.innerHTML = '';
    navEl.innerHTML = '';
    return;
  }

  const langPillsHtml = LANGUAGES.map((l) => {
    const active = l.id === appState.lang;
    return `
      <button
        type="button"
        class="lang-pill ${active ? 'active' : ''}"
        data-header-lang="${l.id}"
        aria-pressed="${active ? 'true' : 'false'}"
        lang="${l.htmlLang}"
      >
        ${escapeHTML(l.shortLabel)}
      </button>
    `;
  }).join('');

  headerEl.innerHTML = `
    <div class="app-header-inner">
      <button type="button" id="header-brand-btn" class="brand-lockup" aria-label="SAHAJ Home">
        <img src="./assets/sahaj-logo.svg" alt="" class="brand-logo-img" width="40" height="40" />
        <span class="brand-name">${escapeHTML(t(appState.lang, 'brandName'))}</span>
      </button>

      <div class="lang-selector-group" role="group" aria-label="Language selection">
        ${langPillsHtml}
      </div>
      <button type="button" id="header-preferences-btn" class="header-preferences-btn" aria-label="${escapeHTML(t(appState.lang, 'preferencesOpen'))}" title="${escapeHTML(t(appState.lang, 'preferencesOpen'))}">
        ${icons.settings}
      </button>
    </div>
  `;

  headerEl.querySelector('#header-brand-btn')?.addEventListener('click', () => {
    navigateTo('home');
  });
  headerEl.querySelector('#header-preferences-btn')?.addEventListener('click', () => navigateTo('preferences'));

  headerEl.querySelectorAll('[data-header-lang]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextLang = btn.getAttribute('data-header-lang');
      if (nextLang && nextLang !== appState.lang) {
        setLanguage(nextLang, { notify: true, speakFeedback: false });
        render();
      }
    });
  });

  // Strictly 3-item bottom navigation: Home, Reminders, Help
  const navItems = [
    { id: 'home', label: t(appState.lang, 'navHome'), icon: icons.home },
    { id: 'reminders', label: t(appState.lang, 'navReminders'), icon: icons.bell },
    { id: 'help', label: t(appState.lang, 'navHelp'), icon: icons.helpCircle }
  ];

  const activeNavId = ['reminders', 'history', 'help'].includes(appState.screen)
    ? appState.screen === 'history' ? 'reminders' : appState.screen
    : appState.screen === 'preferences' ? '' : 'home';

  navEl.innerHTML = `
    <div class="bottom-nav-inner">
      ${navItems
        .map(
          (item) => `
          <button
            type="button"
            class="nav-item ${activeNavId === item.id ? 'active' : ''}"
            data-nav-screen="${item.id}"
            aria-current="${activeNavId === item.id ? 'page' : 'false'}"
          >
            ${item.icon}
            <span>${escapeHTML(item.label)}</span>
          </button>
        `
        )
        .join('')}
    </div>
  `;

  navEl.querySelectorAll('[data-nav-screen]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.getAttribute('data-nav-screen');
      if (target === 'help') {
        appState.help.selectedTopicId = null;
      }
      navigateTo(target, { topicId: null });
    });
  });
}

function clearVoiceTimers() {
  clearTimeout(processingTimer);
  clearTimeout(stopFallbackTimer);
}

function resetVoiceState({
  micState = 'idle',
  preserveTranscript = false,
  showFallback = appState.voice.showFallback || !isSpeechRecognitionSupported()
} = {}) {
  clearVoiceTimers();
  voiceSessionToken += 1;
  appState.voice = {
    micState,
    transcript: preserveTranscript ? appState.voice.transcript : '',
    statusText: '',
    errorNotice: '',
    assistantReply: '',
    createdReminder: null,
    reminderDraft: null,
    showFallback,
    hasProcessedCurrentSession: false
  };
}

function cleanupScreenTransition(fromScreen, toScreen) {
  clearVoiceTimers();
  if (fromScreen === 'voice' && toScreen !== 'voice') {
    voiceSessionToken += 1;
    voiceRecognizer.abort();
    // Ensure Voice never remains stuck in 'processing' when returning via Back.
    if (appState.voice.micState === 'processing' || appState.voice.micState === 'listening') {
      appState.voice.micState = 'idle';
      appState.voice.statusText = '';
    }
    appState.voice.hasProcessedCurrentSession = false;
  }
  if (fromScreen === 'read-aloud' && toScreen !== 'read-aloud') {
    speechPlayer.stop();
    appState.readAloud.ttsState = 'idle';
    appState.readAloud.errorNotice = '';
  }
  if (fromScreen === 'help' && toScreen !== 'help') {
    speechPlayer.stop();
    appState.help.isReadingTopic = false;
  }
}

function syncBrowserHash(screen, { replace = false, topicId = null } = {}) {
  const targetHash = buildHash(screen, topicId);
  if (window.location.hash === targetHash) return;
  if (replace && window.history?.replaceState) {
    window.history.replaceState(null, '', targetHash);
  } else {
    window.location.hash = targetHash;
  }
}

function focusMainHeading() {
  const h1 = mainEl.querySelector('h1');
  if (h1) {
    h1.setAttribute('tabindex', '-1');
    h1.focus({ preventScroll: true });
  }
}

function navigateTo(screen, { focusMain = true, replace = false, fromHashChange = false, topicId = undefined } = {}) {
  const resolvedScreen = VALID_SCREENS.has(screen) ? screen : (store.isOnboarded() ? 'home' : 'welcome');
  const resolvedTopicId =
    resolvedScreen === 'help'
      ? (topicId !== undefined ? topicId : appState.help.selectedTopicId)
      : null;

  if (resolvedScreen === 'message-review' && !appState.messageReview.draft) {
    return navigateTo(store.isOnboarded() ? 'home' : 'welcome', {
      focusMain,
      replace: true,
      fromHashChange: false
    });
  }

  if (resolvedScreen === 'reminder-review' && !appState.reminderReview.draft) {
    return navigateTo(store.isOnboarded() ? 'home' : 'welcome', {
      focusMain,
      replace: true,
      fromHashChange: false
    });
  }

  if (activeModalClose) {
    activeModalClose({ restoreFocus: false });
  }

  cleanupScreenTransition(appState.screen, resolvedScreen);

  if (appState.screen !== resolvedScreen) {
    appState.previousScreen = appState.screen;
  }
  appState.screen = resolvedScreen;
  if (resolvedScreen === 'help') {
    appState.help.selectedTopicId = resolvedTopicId;
  }

  if (!fromHashChange) {
    syncBrowserHash(resolvedScreen, { replace, topicId: resolvedTopicId });
  }

  render();

  if (focusMain) {
    focusMainHeading();
  }
}

function startVoiceSession() {
  speechPlayer.stop();
  const supported = isSpeechRecognitionSupported();
  resetVoiceState({
    micState: supported ? 'listening' : 'error',
    preserveTranscript: false,
    showFallback: !supported
  });
  if (!supported) {
    appState.voice.statusText = t(appState.lang, 'errorStatus');
    appState.voice.errorNotice = t(appState.lang, 'speechUnsupportedNotice');
  } else {
    appState.voice.statusText = t(appState.lang, 'listeningStatus');
  }

  navigateTo('voice');

  if (supported) {
    beginListening();
  }
}

function beginListening() {
  voiceRecognizer.abort();
  clearVoiceTimers();
  voiceSessionToken += 1;
  const myToken = voiceSessionToken;

  appState.voice.micState = 'listening';
  appState.voice.statusText = t(appState.lang, 'listeningStatus');
  appState.voice.errorNotice = '';
  if (!appState.voice.reminderDraft) {
    appState.voice.assistantReply = '';
  }
  appState.voice.createdReminder = null;
  appState.voice.hasProcessedCurrentSession = false;
  render();

  voiceRecognizer.start({
    lang: appState.lang,
    onInterim: (text) => {
      if (myToken !== voiceSessionToken || appState.screen !== 'voice') return;
      appState.voice.transcript = text;
      const box = mainEl.querySelector('.transcript-box');
      if (box) {
        box.innerHTML = `<p class="transcript-text">“${escapeHTML(text)}”</p>`;
      }
    },
    onFinal: (finalText) => {
      if (myToken !== voiceSessionToken || appState.screen !== 'voice') return;
      clearTimeout(stopFallbackTimer);
      if (appState.voice.hasProcessedCurrentSession) return;

      const candidate = (finalText || appState.voice.transcript || '').trim();
      if (!candidate) {
        appState.voice.micState = 'error';
        appState.voice.statusText = t(appState.lang, 'errorStatus');
        appState.voice.errorNotice = t(appState.lang, 'noSpeechNotice');
        render();
        return;
      }
      processVoiceCommand(candidate, myToken);
    },
    onError: (errCode) => {
      if (myToken !== voiceSessionToken || appState.screen !== 'voice') return;
      clearTimeout(stopFallbackTimer);
      if (appState.voice.hasProcessedCurrentSession) return;

      appState.voice.micState = 'error';
      appState.voice.statusText = t(appState.lang, 'errorStatus');
      const errorType = getSpeechRecognitionErrorType(errCode);
      if (errorType === 'permission') {
        appState.voice.errorNotice = t(appState.lang, 'micDeniedNotice');
        appState.voice.showFallback = true;
      } else if (errorType === 'microphone') {
        appState.voice.errorNotice = t(appState.lang, 'micUnavailableNotice');
        appState.voice.showFallback = true;
      } else if (errorType === 'network') {
        appState.voice.errorNotice = t(appState.lang, 'speechNetworkNotice');
        appState.voice.showFallback = true;
      } else if (errorType === 'no-speech') {
        appState.voice.errorNotice = t(appState.lang, 'noSpeechNotice');
      } else if (errorType === 'unsupported') {
        appState.voice.errorNotice = t(appState.lang, 'speechUnsupportedNotice');
        appState.voice.showFallback = true;
      } else {
        appState.voice.errorNotice = t(appState.lang, 'speechStartFailedNotice');
        appState.voice.showFallback = true;
      }
      render();
    }
  });
}

function stopListeningAndResolve() {
  if (appState.voice.micState !== 'listening' || appState.voice.hasProcessedCurrentSession) return;

  const myToken = voiceSessionToken;
  clearTimeout(stopFallbackTimer);

  if (voiceRecognizer.active) {
    appState.voice.micState = 'processing';
    appState.voice.statusText = t(appState.lang, 'processingStatus');
    render();
    // Let recognition.onend -> onFinal process the command exactly once.
    voiceRecognizer.stop();

    // Safety fallback if a browser fails to emit onend after stop().
    stopFallbackTimer = setTimeout(() => {
      if (myToken !== voiceSessionToken || appState.screen !== 'voice') return;
      if (appState.voice.hasProcessedCurrentSession) return;
      voiceRecognizer.abort();
      const candidate = appState.voice.transcript.trim();
      if (candidate) {
        processVoiceCommand(candidate, myToken);
      } else {
        appState.voice.micState = 'error';
        appState.voice.statusText = t(appState.lang, 'errorStatus');
        appState.voice.errorNotice = t(appState.lang, 'noSpeechNotice');
        render();
      }
    }, 750);
    return;
  }

  const candidate = appState.voice.transcript.trim();
  if (candidate) {
    processVoiceCommand(candidate, myToken);
  } else {
    appState.voice.micState = 'error';
    appState.voice.statusText = t(appState.lang, 'errorStatus');
    appState.voice.errorNotice = t(appState.lang, 'noSpeechNotice');
    render();
  }
}

function getValidationField(errorCode) {
  if (errorCode === 'missing_title') return 'title';
  if (errorCode === 'invalid_date' || errorCode === 'past_datetime') return 'date';
  if (errorCode === 'invalid_time') return 'time';
  return 'title';
}

function validateReminderDraft(draft, lang, ignoreId = null) {
  const result = validateReminderInput(
    {
      title: draft?.title || '',
      date: draft?.date || '',
      time: draft?.time || ''
    },
    {
      existingReminders: store.getReminders(),
      ignoreId,
      allowPast: false
    }
  );
  if (result.valid) {
    return { valid: true, errorCode: null, message: '', field: null };
  }
  return {
    valid: false,
    errorCode: result.errorCode,
    message: getReminderValidationMessage(lang, result.errorCode),
    field: getValidationField(result.errorCode)
  };
}

function buildReminderClarificationPrompt(parsed, lang) {
  if (parsed.invalidTime) {
    return t(lang, 'reminderValidationInvalidTime');
  }
  if (parsed.invalidDate) {
    return t(lang, 'reminderValidationInvalidDate');
  }

  const missing = parsed.missingFields || [];
  const hasTitle = !missing.includes('title') && Boolean(parsed.title);
  const hasDate = !missing.includes('date') && Boolean(parsed.date);
  const hasTime = !missing.includes('time') && Boolean(parsed.time);

  if (!hasTitle && !hasDate && !hasTime) {
    return t(lang, 'clarifyAskAll');
  }
  if (!hasTitle) {
    return t(lang, 'clarifyAskTitle');
  }
  if (!hasDate && !hasTime) {
    return t(lang, 'clarifyAskDateTime').replace('{title}', parsed.title);
  }
  if (!hasDate) {
    return t(lang, 'clarifyAskDate').replace('{title}', parsed.title);
  }
  return t(lang, 'clarifyAskTime')
    .replace('{title}', parsed.title)
    .replace('{date}', formatAppDate(parsed.date, lang));
}

function enterVoiceClarification(draft, promptText, errorText = '') {
  appState.voice.reminderDraft = {
    title: draft?.title || '',
    date: draft?.date || null,
    time: draft?.time || null,
    periodHint: draft?.periodHint || null,
    language: draft?.language || appState.lang
  };
  appState.voice.micState = errorText ? 'error' : 'idle';
  appState.voice.statusText = t(appState.lang, 'clarifyReminderHeading');
  appState.voice.errorNotice = errorText;
  appState.voice.assistantReply = promptText;
  appState.voice.createdReminder = null;
  appState.voice.showFallback = true;
  appState.voice.hasProcessedCurrentSession = false;
  render();
  announce(errorText ? `${errorText} ${promptText}` : promptText);
  speakAssistantResponse(errorText ? `${errorText} ${promptText}` : promptText, appState.lang);
}

function openReminderReviewFromDraft(draft, validationError = '') {
  const cleanDraft = {
    title: String(draft.title || '').trim(),
    date: draft.date,
    time: draft.time,
    language: draft.language || appState.lang
  };
  appState.voice.reminderDraft = null;
  appState.reminderReview = {
    draft: cleanDraft,
    isEditing: false,
    isSaved: false,
    validationError
  };
  writeSessionJSON(SESSION_KEYS.REMINDER_DRAFT, cleanDraft);
  navigateTo('reminder-review');
}

function handleParsedReminder(parsed) {
  const missing = parsed.missingFields || [];
  if (missing.length > 0 || parsed.invalidTime || parsed.invalidDate) {
    const prompt = buildReminderClarificationPrompt(parsed, appState.lang);
    const errText = parsed.invalidTime
      ? t(appState.lang, 'reminderValidationInvalidTime')
      : parsed.invalidDate
        ? t(appState.lang, 'reminderValidationInvalidDate')
        : '';
    enterVoiceClarification(parsed, prompt, errText);
    return;
  }

  const validation = validateReminderDraft(parsed, appState.lang);
  if (!validation.valid) {
    if (validation.errorCode === 'past_datetime') {
      const todayISO = getTodayISO();
      const keptDate = parsed.date >= todayISO ? parsed.date : null;
      const nextDraft = {
        title: parsed.title,
        date: keptDate,
        time: null,
        periodHint: null,
        language: parsed.language || appState.lang
      };
      const followUp = buildReminderClarificationPrompt(
        {
          ...nextDraft,
          missingFields: keptDate ? ['time'] : ['date', 'time'],
          invalidTime: false,
          invalidDate: false
        },
        appState.lang
      );
      enterVoiceClarification(nextDraft, followUp, validation.message);
      return;
    }

    if (validation.errorCode === 'duplicate') {
      openReminderReviewFromDraft(parsed, validation.message);
      return;
    }

    const followUp = buildReminderClarificationPrompt(
      {
        ...parsed,
        missingFields: parsed.title ? ['date', 'time'] : ['title', 'date', 'time']
      },
      appState.lang
    );
    enterVoiceClarification(parsed, followUp, validation.message);
    return;
  }

  openReminderReviewFromDraft(parsed, '');
}

function resolveConversationReminder(parsed = {}) {
  const reminders = store.getReminders();
  const identifier = parsed.reminderId;
  if (identifier) {
    const identified = reminders.find((item) => item.id === identifier);
    if (identified) return identified;
  }
  const task = String(parsed.taskDescription || parsed.title || '').trim().toLowerCase();
  if (!task) return null;
  const matches = reminders.filter((item) => {
    const title = item.title.trim().toLowerCase();
    return title === task || title.includes(task) || task.includes(title);
  });
  return matches.length === 1 ? matches[0] : null;
}

function handleUpdateReminder(parsed) {
  const target = resolveConversationReminder(parsed);
  if (!target) {
    appState.conversation.setPendingClarification({
      intent: 'edit_reminder',
      reminderId: null,
      taskDescription: parsed.taskDescription || '',
      missingInformation: ['reminderId']
    });
    appState.voice.micState = 'success';
    showAssistantResponse('clarify-target');
    return;
  }
  const patch = {};
  if (parsed.date) patch.date = parsed.date;
  if (parsed.time) patch.time = parsed.time;
  if (parsed.title && parsed.title !== target.title) {
    const looksLikeNewTitle = !/(reminder|change|update|edit|badlo|badal|that|just|last)/i.test(parsed.title);
    if (looksLikeNewTitle) patch.title = parsed.title;
  }
  if (!Object.keys(patch).length) {
    appState.conversation.setPendingClarification({
      intent: 'edit_reminder',
      reminderId: target.id,
      taskDescription: target.title,
      missingInformation: ['date or time']
    });
    appState.voice.micState = 'success';
    showAssistantResponse('clarify-change');
    return;
  }
  const result = updateReminderFromIntent({
    store,
    target,
    patch,
    validate: (draft, ignoreId) => validateReminderDraft(draft, appState.lang, ignoreId)
  });
  if (!result.ok && result.reason === 'invalid') {
    appState.voice.micState = 'error';
    showAssistantResponse('validation-error', { errorMessage: result.validation.message });
    return;
  }
  if (!result.ok) {
    appState.voice.micState = 'error';
    showAssistantMessage(composeOperationResponse({ operation: 'update', confirmed: false, language: appState.lang }));
    return;
  }
  const updated = result.reminder;
  appState.conversation.rememberReminderAction('update', updated);
  appState.conversation.clearPendingClarification();
  appState.voice.createdReminder = updated;
  appState.voice.micState = 'success';
  const changes = [];
  if (patch.title) changes.push(`task ${patch.title}`);
  if (patch.date) changes.push(formatAppDate(patch.date, appState.lang));
  if (patch.time) changes.push(formatAppTime(patch.time));
  showAssistantMessage(composeOperationResponse({ operation: 'update', confirmed: true, language: appState.lang,
    title: updated.title,
    change: changes.join(', ')
  }));
}

function handleDeleteReminder(parsed) {
  const target = resolveConversationReminder(parsed);
  if (!target) {
    appState.conversation.setPendingClarification({
      intent: 'delete_reminder',
      reminderId: null,
      taskDescription: parsed.taskDescription || '',
      missingInformation: ['reminderId']
    });
    appState.voice.micState = 'success';
    showAssistantResponse('clarify-target');
    return;
  }
  if (parsed.confirmed !== true) {
    appState.conversation.setPendingClarification({
      intent: 'delete_reminder',
      reminderId: target.id,
      taskDescription: target.title,
      missingInformation: ['confirmation']
    });
    appState.voice.micState = 'success';
    showAssistantResponse('confirm-delete', { title: target.title });
    return;
  }
  const result = deleteReminderFromIntent({ store, reminderId: target.id, confirmed: parsed.confirmed });
  if (!result.ok) {
    appState.voice.micState = 'error';
    showAssistantMessage(composeOperationResponse({ operation: 'delete', confirmed: false, language: appState.lang }));
    return;
  }
  const deleted = result.reminder;
  appState.conversation.rememberReminderAction('delete', deleted);
  appState.conversation.clearPendingClarification();
  appState.voice.micState = 'success';
  appState.voice.createdReminder = null;
  render();
  if (deleted) {
    showToast(t(appState.lang, 'reminderDeletedToast'), {
      label: t(appState.lang, 'undo'),
      onClick: () => {
        store.restoreReminder(deleted);
        appState.conversation.rememberReminderAction('restore', deleted);
        render();
      }
    });
  }
  showAssistantMessage(composeOperationResponse({
    operation: 'delete',
    confirmed: true,
    language: appState.lang,
    title: deleted?.title || target.title
  }));
}

function handleQueryReminders(parsed) {
  if (parsed.dateNeedsClarification) {
    appState.voice.micState = 'success';
    showAssistantResponse('clarify-next-week');
    return;
  }
  const date = parsed.date;
  const task = String(parsed.taskDescription || parsed.title || '').trim();
  const matches = findReminderMatches(store.getReminders(), {
    date,
    taskDescription: task,
    excludeReminderIds: parsed.excludeReminderIds || []
  });
  appState.conversation.rememberReminderList(matches, { date, taskDescription: task });
  appState.voice.micState = 'success';
  const items = matches.map((item) => ({
    title: item.title,
    when: `${formatAppDate(item.date, appState.lang)}, ${formatAppTime(item.time)}`
  }));
  showAssistantResponse(matches.length ? 'list' : 'no-results', {
    items,
    dateLabel: date ? formatAppDate(date, appState.lang) : ''
  });
}

function processVoiceCommand(rawText, token = voiceSessionToken) {
  const cleanText = (rawText || '').trim();
  if (!cleanText || appState.voice.hasProcessedCurrentSession) return;

  appState.voice.hasProcessedCurrentSession = true;
  appState.voice.transcript = cleanText;
  appState.voice.micState = 'processing';
  appState.voice.statusText = t(appState.lang, 'processingStatus');
  appState.voice.errorNotice = '';
  appState.voice.assistantReply = '';
  render();

  clearTimeout(processingTimer);
  processingTimer = setTimeout(async () => {
    if (token !== voiceSessionToken || appState.screen !== 'voice') return;

    if (appState.voice.reminderDraft) {
      if (/^(cancel|stop|never\s*mind|radd|रद्द|छोड़ो|band\s*karo)\b/i.test(cleanText)) {
        resetVoiceState({ preserveTranscript: false });
        navigateTo('home');
        return;
      }
      const merged = parseReminderClarification(cleanText, appState.voice.reminderDraft, appState.lang);
      handleParsedReminder(merged);
      return;
    }

    const parsed = await recognizeIntent(cleanText, appState.lang, new Date(), {
      conversationManager: appState.conversation,
      reminders: store.getReminders(),
      hasReminderDraft: Boolean(appState.voice.reminderDraft),
      preferences: appState.preferences
    });
    if (token !== voiceSessionToken || appState.screen !== 'voice') return;
    if (
      ['edit_reminder', 'delete_reminder', 'set_date_time'].includes(parsed.intent) &&
      parsed.confidence < 0.85
    ) {
      appState.conversation.setPendingClarification({
        intent: parsed.intent,
        reminderId: parsed.reminderId || null,
        taskDescription: parsed.taskDescription || '',
        missingInformation: parsed.missingInformation || ['confirmation']
      });
      appState.voice.assistantReply = appState.lang === 'hi'
        ? 'मैं पूरी तरह निश्चित नहीं हूँ। कृपया रिमाइंडर और बदलाव की पुष्टि करें।'
        : appState.lang === 'hinglish'
          ? 'Mujhe poori tarah yakin nahi hai. Kripya reminder aur change confirm karein.'
          : 'I am not confident enough to change or delete a reminder. Please clarify the reminder and requested action.';
      appState.voice.micState = 'success';
      showAssistantMessage(appState.voice.assistantReply);
      return;
    }

    const legacyIntent = parsed.legacyIntent || parsed.intent;

    if (legacyIntent === 'prepare_message') {
      const draft = {
        recipient: parsed.recipient,
        recipientPhone: '',
        channel: 'sms',
        message: parsed.message
      };
      appState.messageReview = {
        draft,
        isEditing: false,
        isSent: false,
        isSending: false,
        recipientConsentConfirmed: false,
        messageStatus: null,
        messageError: '',
        messageId: null,
        idempotencyKey: null,
        messageOutcomeUnknown: false,
        messageRetryable: false
      };
      writeSessionJSON(SESSION_KEYS.DRAFT, draft);
      navigateTo('message-review');
      return;
    }

    if (legacyIntent === 'create_reminder') {
      const missingFields = [];
      if (!parsed.title && !parsed.taskDescription) missingFields.push('title');
      if (!parsed.date) missingFields.push('date');
      if (!parsed.time) missingFields.push('time');
      handleParsedReminder({
        ...parsed,
        title: parsed.title || parsed.taskDescription,
        missingFields: [...new Set([...missingFields, ...(parsed.missingFields || [])])],
        language: parsed.language || appState.lang
      });
      return;
    }

    if (legacyIntent === 'update_reminder') {
      handleUpdateReminder(parsed);
      return;
    }

    if (legacyIntent === 'delete_reminder') {
      handleDeleteReminder(parsed);
      return;
    }

    if (legacyIntent === 'query_reminders') {
      handleQueryReminders(parsed);
      return;
    }

    if (legacyIntent === 'cancel_operation') {
      resetVoiceState({ preserveTranscript: true });
      appState.voice.micState = 'success';
      showAssistantResponse('cancel-confirmed');
      return;
    }

    if (legacyIntent === 'read_aloud') {
      if (parsed.text) {
        appState.readAloud.text = parsed.text;
        writeSessionJSON(SESSION_KEYS.READ_ALOUD_TEXT, parsed.text);
      }
      navigateTo('read-aloud');
      return;
    }

    if (legacyIntent === 'open_reminders') {
      navigateTo('reminders');
      return;
    }

    if (legacyIntent === 'open_help') {
      appState.help.selectedTopicId = null;
      navigateTo('help', { topicId: null });
      return;
    }

    if (legacyIntent === 'change_language') {
      setLanguage(parsed.targetLang, { notify: true, speakFeedback: true });
      appState.voice.micState = 'success';
      appState.voice.statusText = t(appState.lang, 'successStatus');
      appState.voice.assistantReply = t(appState.lang, 'langChangedToast');
      render();
      return;
    }

    if (legacyIntent === 'answer') {
      appState.voice.micState = 'success';
      appState.voice.statusText = t(appState.lang, 'successStatus');
      showAssistantResponse('general', { modelReply: parsed.reply });
      return;
    }

    appState.voice.micState = 'error';
    appState.voice.statusText = t(appState.lang, 'errorStatus');
    appState.voice.showFallback = true;
    showAssistantResponse('unsupported');
  }, 450);
}

function getFocusableElements(container) {
  const selector = [
    'a[href]',
    'button:not([disabled])',
    'input:not([disabled]):not([type="hidden"])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    '[tabindex]:not([tabindex="-1"])'
  ].join(', ');
  return Array.from(container.querySelectorAll(selector)).filter((el) => {
    const style = window.getComputedStyle(el);
    return style.display !== 'none' && style.visibility !== 'hidden';
  });
}

function openReminderModal(existingReminder = null) {
  if (activeModalClose) {
    activeModalClose({ restoreFocus: false });
  }

  const triggerEl = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const fallbackSelector = existingReminder
    ? `.js-edit-reminder[data-id="${CSS.escape ? CSS.escape(existingReminder.id) : existingReminder.id}"]`
    : '#add-reminder-btn';

  modalRoot.hidden = false;

  const handleBackdropClick = (e) => {
    if (e.target === modalRoot) {
      close({ restoreFocus: true });
    }
  };

  const handleModalKeydown = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close({ restoreFocus: true });
      return;
    }
    if (e.key !== 'Tab') return;

    const focusables = getFocusableElements(modalRoot);
    if (!focusables.length) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];

    if (e.shiftKey) {
      if (document.activeElement === first || !modalRoot.contains(document.activeElement)) {
        e.preventDefault();
        last.focus();
      }
    } else if (document.activeElement === last || !modalRoot.contains(document.activeElement)) {
      e.preventDefault();
      first.focus();
    }
  };

  const close = ({ restoreFocus = true } = {}) => {
    modalRoot.removeEventListener('click', handleBackdropClick);
    modalRoot.removeEventListener('keydown', handleModalKeydown);
    modalRoot.hidden = true;
    modalRoot.innerHTML = '';
    activeModalClose = null;

    if (restoreFocus) {
      if (triggerEl && document.contains(triggerEl)) {
        triggerEl.focus();
      } else {
        const fallbackEl = mainEl.querySelector(fallbackSelector);
        fallbackEl?.focus();
      }
    }
  };

  activeModalClose = close;
  modalRoot.addEventListener('click', handleBackdropClick);
  modalRoot.addEventListener('keydown', handleModalKeydown);

  const view = renderReminderModal({
    lang: appState.lang,
    initialReminder: existingReminder,
    onClose: () => close({ restoreFocus: true }),
    onSpeakInstead: () => {
      close({ restoreFocus: false });
      startVoiceSession();
    },
    onSave: ({ title, date, time, category }) => {
      const validation = validateReminderDraft(
        { title, date, time },
        appState.lang,
        existingReminder?.id || null
      );
      if (!validation.valid) {
        return {
          valid: false,
          message: validation.message,
          field: validation.field
        };
      }

      if (existingReminder) {
        store.updateReminder(existingReminder.id, { title, date, time, category });
        showToast(t(appState.lang, 'reminderUpdatedToast'));
      } else {
        store.addReminder({ title, date, time, category, language: appState.lang });
        showToast(t(appState.lang, 'reminderAddedToast'));
      }
      close({ restoreFocus: false });
      render();
      requestAnimationFrame(() => {
        mainEl.querySelector(fallbackSelector)?.focus();
      });
      return { valid: true };
    }
  });

  modalRoot.innerHTML = view.html;
  view.mount(modalRoot);
}

function refreshVoices() {
  const voices = speechPlayer.getVoices();
  appState.readAloud.voices = voices;
  if (!appState.readAloud.selectedVoiceURI && voices.length) {
    const picked = speechPlayer.pickBestVoice(appState.lang);
    if (picked) appState.readAloud.selectedVoiceURI = picked.voiceURI;
  }
}

function renderCurrentScreen() {
  const lang = appState.lang;
  switch (appState.screen) {
    case 'welcome':
      return renderWelcomeScreen({
        lang,
        onGetStarted: () => navigateTo('language')
      });

    case 'language':
      return renderLanguageScreen({
        selectedLang: lang,
        showBack: store.isOnboarded(),
        onSelect: (nextLang) => {
          setLanguage(nextLang);
          render();
        },
        onContinue: () => {
          store.setOnboarded(true);
          navigateTo('home');
        },
        onBack: () => navigateTo('home')
      });

    case 'voice':
      return renderVoiceScreen({
        lang,
        preferences: appState.preferences,
        ...appState.voice,
        onBack: () => {
          voiceRecognizer.abort();
          speechPlayer.stop();
          resetVoiceState({ preserveTranscript: false });
          navigateTo('home');
        },
        onMicTap: () => {
          if (appState.voice.micState === 'listening') {
            stopListeningAndResolve();
          } else if (appState.voice.micState !== 'processing') {
            beginListening();
          }
        },
        onStopListening: () => stopListeningAndResolve(),
        onRetry: () => beginListening(),
        onCancel: () => {
          voiceRecognizer.abort();
          speechPlayer.stop();
          resetVoiceState({ preserveTranscript: false });
          navigateTo('home');
        },
        onToggleFallback: () => {
          appState.voice.showFallback = !appState.voice.showFallback;
          render();
        },
        onSubmitText: (text) => {
          voiceRecognizer.abort();
          clearVoiceTimers();
          voiceSessionToken += 1;
          appState.voice.hasProcessedCurrentSession = false;
          processVoiceCommand(text, voiceSessionToken);
        },
        onOpenReminders: () => navigateTo('reminders'),
        onOpenReadAloud: () => navigateTo('read-aloud')
      });

    case 'message-review':
      return renderMessageReviewScreen({
        lang,
        draft: appState.messageReview.draft,
        isEditing: appState.messageReview.isEditing,
        isSent: appState.messageReview.isSent,
        isSending: appState.messageReview.isSending,
        recipientConsentConfirmed: appState.messageReview.recipientConsentConfirmed,
        messageOutcomeUnknown: appState.messageReview.messageOutcomeUnknown,
        messageRetryable: appState.messageReview.messageRetryable,
        messageStatus: appState.messageReview.messageStatus,
        messageError: appState.messageReview.messageError,
        onBack: () => {
          if (appState.messageReview.isSending) return;
          speechPlayer.stop();
          if (appState.previousScreen === 'voice' && window.history.length > 1) {
            window.history.back();
          } else {
            navigateTo('voice');
          }
        },
        onToggleEdit: (editing) => {
          if (appState.messageReview.isSending || appState.messageReview.messageOutcomeUnknown) return;
          appState.messageReview.isEditing = editing;
          render();
        },
        onSaveEdit: (updatedDraft) => {
          appState.messageReview.draft = updatedDraft;
          appState.messageReview.isEditing = false;
          appState.messageReview.messageError = '';
          appState.messageReview.idempotencyKey = null;
          appState.messageReview.messageRetryable = false;
          appState.messageReview.recipientConsentConfirmed = false;
          appState.messageReview.messageOutcomeUnknown = false;
          writeSessionJSON(SESSION_KEYS.DRAFT, updatedDraft);
          render();
        },
        onRecipientConsentChange: (confirmed) => {
          appState.messageReview.recipientConsentConfirmed = confirmed;
          render();
        },
        onListen: () => {
          const d = appState.messageReview.draft;
          if (d) {
            speakWithPreferences(`${d.recipient}: ${d.message}`, { lang });
          }
        },
        onSendConfirm: async () => {
          const d = appState.messageReview.draft;
          if (!d || appState.messageReview.isSending || appState.messageReview.messageOutcomeUnknown) return;
          if (!appState.messageReview.recipientConsentConfirmed) {
            appState.messageReview.messageError = t(lang, 'messageErrorConsentRequired');
            render();
            return;
          }
          if (!/^\+[1-9]\d{7,14}$/.test(d.recipientPhone || '')) {
            appState.messageReview.messageError = t(lang, 'messageErrorInvalidRecipient');
            render();
            return;
          }
          appState.messageReview.isSending = true;
          appState.messageReview.messageError = '';
          appState.messageReview.idempotencyKey ||= createMessageIdempotencyKey();
          appState.messageReview.messageRetryable = false;
          writeSessionJSON(SESSION_KEYS.DRAFT, {
            ...d,
            idempotencyKey: appState.messageReview.idempotencyKey,
            messageOutcomeUnknown: false
          });
          render();
          try {
            const result = await sendMessage({
              recipient: d.recipientPhone,
              message: d.message,
              channel: d.channel || 'sms',
              idempotencyKey: appState.messageReview.idempotencyKey
            });
            appState.messageReview.isSending = false;
            appState.messageReview.isSent = true;
            appState.messageReview.messageStatus = result.status;
            appState.messageReview.messageId = result.messageId;
            appState.messageReview.messageOutcomeUnknown = false;
            appState.messageReview.messageRetryable = false;
            writeSessionJSON(SESSION_KEYS.DRAFT, null);
            render();
            const spoken = t(lang, 'messageSentSpoken').replace('{recipient}', d.recipient);
            speakWithPreferences(spoken, { lang });
            pollMessageStatus(result.messageId);
          } catch (error) {
            appState.messageReview.isSending = false;
            appState.messageReview.messageError = localizedMessageError(lang, error);
            appState.messageReview.messageRetryable = error?.retryable === true;
            appState.messageReview.messageOutcomeUnknown = !appState.messageReview.messageRetryable &&
              (error?.name === 'TypeError' || error?.name === 'AbortError' ||
                (error?.status >= 500 && ![
                  'messaging_not_configured',
                  'messaging_provider_rejected',
                  'messaging_provider_rate_limited'
                ].includes(error?.message)) ||
                ['message_outcome_unknown', 'messaging_provider_unavailable', 'messaging_provider_invalid_response']
                  .includes(error?.message));
            if (appState.messageReview.messageOutcomeUnknown || appState.messageReview.messageRetryable) {
              writeSessionJSON(SESSION_KEYS.DRAFT, {
                ...d,
                idempotencyKey: appState.messageReview.idempotencyKey,
                messageOutcomeUnknown: appState.messageReview.messageOutcomeUnknown,
                messageRetryable: appState.messageReview.messageRetryable
              });
            }
            render();
            speakWithPreferences(appState.messageReview.messageError, { lang });
          }
        },
        onCancel: () => {
          if (appState.messageReview.isSending) return;
          speechPlayer.stop();
          clearTimeout(messageStatusPollTimer);
          appState.messageReview.draft = null;
          appState.messageReview.isEditing = false;
          appState.messageReview.isSent = false;
          appState.messageReview.isSending = false;
          appState.messageReview.messageStatus = null;
          appState.messageReview.messageError = '';
          appState.messageReview.messageId = null;
          appState.messageReview.idempotencyKey = null;
          appState.messageReview.messageOutcomeUnknown = false;
          appState.messageReview.messageRetryable = false;
          appState.messageReview.recipientConsentConfirmed = false;
          writeSessionJSON(SESSION_KEYS.DRAFT, null);
          navigateTo('home');
        },
        onBackHome: () => {
          speechPlayer.stop();
          clearTimeout(messageStatusPollTimer);
          appState.messageReview.draft = null;
          appState.messageReview.isEditing = false;
          appState.messageReview.isSent = false;
          appState.messageReview.isSending = false;
          appState.messageReview.messageStatus = null;
          appState.messageReview.messageError = '';
          appState.messageReview.messageId = null;
          appState.messageReview.idempotencyKey = null;
          appState.messageReview.messageOutcomeUnknown = false;
          appState.messageReview.messageRetryable = false;
          appState.messageReview.recipientConsentConfirmed = false;
          writeSessionJSON(SESSION_KEYS.DRAFT, null);
          navigateTo('home');
        }
      });

    case 'reminder-review': {
      const liveValidationError = appState.reminderReview.validationError && appState.reminderReview.draft
        ? validateReminderDraft(appState.reminderReview.draft, lang).message
        : '';
      return renderReminderReviewScreen({
        lang,
        preferences: appState.preferences,
        draft: appState.reminderReview.draft,
        isEditing: appState.reminderReview.isEditing,
        isSaved: appState.reminderReview.isSaved,
        validationError: liveValidationError,
        onBack: () => {
          speechPlayer.stop();
          if (appState.previousScreen === 'voice' && window.history.length > 1) {
            window.history.back();
          } else {
            navigateTo('voice');
          }
        },
        onToggleEdit: (editing) => {
          appState.reminderReview.isEditing = editing;
          if (!editing && appState.reminderReview.draft) {
            const check = validateReminderDraft(appState.reminderReview.draft, lang);
            appState.reminderReview.validationError = check.valid ? '' : check.message;
          }
          render();
        },
        onSaveEdit: (updatedDraft) => {
          const nextDraft = {
            ...appState.reminderReview.draft,
            ...updatedDraft
          };
          const check = validateReminderDraft(nextDraft, lang);
          appState.reminderReview.draft = nextDraft;
          writeSessionJSON(SESSION_KEYS.REMINDER_DRAFT, nextDraft);
          if (!check.valid) {
            appState.reminderReview.validationError = check.message;
            appState.reminderReview.isEditing = true;
            render();
            return;
          }
          appState.reminderReview.validationError = '';
          appState.reminderReview.isEditing = false;
          render();
        },
        onListen: () => {
          const d = appState.reminderReview.draft;
          if (!d) return;
          const spoken = t(lang, 'reminderReviewSpoken')
            .replace('{title}', d.title)
            .replace('{date}', formatAppDate(d.date, lang))
            .replace('{time}', formatAppTime(d.time));
          speakWithPreferences(spoken, { lang });
        },
        onConfirmSave: () => {
          const d = appState.reminderReview.draft;
          if (!d) return;
          const result = createReminderFromDraft({
            store,
            draft: { ...d, language: d.language || lang },
            language: d.language || lang,
            validate: (draft, ignoreId) => validateReminderDraft(draft, lang, ignoreId)
          });
          if (!result.ok && result.reason === 'invalid') {
            appState.reminderReview.validationError = result.validation.message;
            render();
            announce(result.validation.message);
            return;
          }
          if (!result.ok) {
            appState.reminderReview.validationError = composeOperationResponse({
              operation: 'create',
              confirmed: false,
              language: lang
            });
            render();
            announce(appState.reminderReview.validationError);
            presentAssistantResponse(appState.reminderReview.validationError, {
              language: lang,
              speak: (text, { lang: speechLang }) => speakWithPreferences(text, { lang: speechLang })
            });
            return;
          }
          const saved = result.reminder;
          appState.conversation.rememberReminderAction('create', saved);
          appState.reminderReview.draft = saved;
          appState.reminderReview.isSaved = true;
          appState.reminderReview.isEditing = false;
          appState.reminderReview.validationError = '';
          writeSessionJSON(SESSION_KEYS.REMINDER_DRAFT, null);
          render();
          const whenText = `${formatAppDate(saved.date, lang)}, ${formatAppTime(saved.time)}`;
          const confirmation = personalizeResponse(composeOperationResponse({
            operation: 'create',
            confirmed: true,
            language: lang,
            title: saved.title,
            when: whenText
          }), {
            language: lang,
            responseStyle: appState.preferences.personalizationEnabled
              ? appState.preferences.responseStyle
              : 'concise'
          });
          presentAssistantResponse(confirmation, {
            language: lang,
            onDisplay: (text) => {
              if (appState.screen === 'voice') {
                appState.voice.assistantReply = text;
                render();
              }
            },
            speak: (text, { lang: speechLang }) => speakWithPreferences(text, { lang: speechLang })
          });
        },
        onCancel: () => {
          speechPlayer.stop();
          appState.reminderReview = { draft: null, isEditing: false, isSaved: false, validationError: '' };
          writeSessionJSON(SESSION_KEYS.REMINDER_DRAFT, null);
          navigateTo('home');
        },
        onViewReminders: () => {
          speechPlayer.stop();
          appState.reminderReview = { draft: null, isEditing: false, isSaved: false, validationError: '' };
          writeSessionJSON(SESSION_KEYS.REMINDER_DRAFT, null);
          navigateTo('reminders');
        },
        onBackHome: () => {
          speechPlayer.stop();
          appState.reminderReview = { draft: null, isEditing: false, isSaved: false, validationError: '' };
          writeSessionJSON(SESSION_KEYS.REMINDER_DRAFT, null);
          navigateTo('home');
        }
      });
    }

    case 'reminders':
      return renderRemindersScreen({
        lang,
        preferences: appState.preferences,
        reminders: store.getReminders(),
        onAddClick: () => openReminderModal(null),
        onSpeakReminder: () => startVoiceSession(),
        onToggleComplete: (id) => {
          const current = store.getReminders().find((r) => r.id === id);
          if (!current) return;
          store.updateReminder(id, { completed: !current.completed });
          render();
        },
        onEditReminder: (id) => {
          const item = store.getReminders().find((r) => r.id === id);
          if (item) openReminderModal(item);
        },
        onDeleteReminder: (id) => {
          const target = store.getReminders().find((item) => item.id === id);
          if (!target || !window.confirm(t(lang, 'confirmDeleteReminder').replace('{title}', target.title))) return;
          const result = deleteReminderFromIntent({ store, reminderId: id, confirmed: true });
          if (!result.ok) {
            showToast(composeOperationResponse({ operation: 'delete', confirmed: false, language: lang }));
            return;
          }
          const deleted = result.reminder;
          render();
          if (deleted) {
            showToast(t(lang, 'reminderDeletedToast'), {
              label: t(lang, 'undoBtn'),
              onClick: () => {
                store.restoreReminder(deleted);
                render();
              }
            });
          }
        },
        onHistoryClick: () => navigateTo('history')
      });

    case 'history':
      return renderReminderHistoryScreen({
        lang,
        preferences: appState.preferences,
        dashboard: buildReminderDashboard(
          store.getReminders(),
          store.getReminderHistory(),
          { ...appState.historyFilters, now: new Date() }
        ),
        filters: appState.historyFilters,
        onApplyFilters: (nextFilters) => {
          appState.historyFilters = {
            ...appState.historyFilters,
            ...nextFilters
          };
          render();
        },
        onResetFilters: () => {
          appState.historyFilters = {
            search: '',
            date: '',
            status: 'all',
            category: 'all',
            sort: 'newest'
          };
          render();
        },
        onBack: () => navigateTo('reminders')
      });

    case 'preferences':
      refreshVoices();
      return renderPreferencesScreen({
        lang,
        preferences: appState.preferences,
        voices: appState.readAloud.voices,
        onSave: (values) => {
          const preferences = store.updatePreferences(values);
          if (!preferences) {
            showToast(t(appState.lang, 'preferencesSaveFailed'));
            return;
          }
          appState.preferences = preferences;
          appState.lang = appState.preferences.language;
          appState.readAloud.selectedVoiceURI = appState.preferences.voiceURI;
          appState.readAloud.rate = appState.preferences.speechRate;
          render();
          showToast(t(appState.lang, 'preferencesSaved'));
        },
        onReset: () => {
          if (!window.confirm(t(appState.lang, 'preferencesResetConfirm'))) return;
          const preferences = store.resetPreferences();
          if (!preferences) {
            showToast(t(appState.lang, 'preferencesResetFailed'));
            return;
          }
          appState.preferences = preferences;
          appState.lang = appState.preferences.language;
          appState.readAloud.selectedVoiceURI = appState.preferences.voiceURI;
          appState.readAloud.rate = appState.preferences.speechRate;
          render();
          showToast(t(appState.lang, 'preferencesResetDone'));
        },
        onClearConversation: () => {
          if (!window.confirm(t(appState.lang, 'preferencesClearConversationConfirm'))) return;
          appState.conversation.clear();
          showToast(t(appState.lang, 'preferencesClearConversationDone'));
        },
        onClearReminderHistory: () => {
          if (!window.confirm(t(appState.lang, 'preferencesClearReminderHistoryConfirm'))) return;
          const result = store.clearReminderHistory();
          if (!result.ok) {
            showToast(t(appState.lang, 'preferencesClearFailed'));
            return;
          }
          appState.historyFilters = {
            search: '',
            date: '',
            status: 'all',
            category: 'all',
            sort: 'newest'
          };
          showToast(t(appState.lang, 'preferencesClearReminderHistoryDone'));
        },
        onBack: () => navigateTo('home')
      });

    case 'read-aloud':
      refreshVoices();
      return renderReadAloudScreen({
        lang,
        ...appState.readAloud,
        onBack: () => navigateTo('home'),
        onTextChange: (val) => {
          appState.readAloud.text = val;
          appState.readAloud.errorNotice = '';
          writeSessionJSON(SESSION_KEYS.READ_ALOUD_TEXT, val);
          if (appState.readAloud.ttsState !== 'idle') {
            speechPlayer.stop();
            appState.readAloud.ttsState = 'idle';
          }
        },
        onClearText: () => {
          speechPlayer.stop();
          appState.readAloud.text = '';
          appState.readAloud.ttsState = 'idle';
          appState.readAloud.errorNotice = '';
          writeSessionJSON(SESSION_KEYS.READ_ALOUD_TEXT, '');
          render();
        },
        onLoadSample: () => {
          speechPlayer.stop();
          const sample = t(lang, 'sampleReadText');
          appState.readAloud.text = sample;
          appState.readAloud.ttsState = 'idle';
          appState.readAloud.errorNotice = '';
          writeSessionJSON(SESSION_KEYS.READ_ALOUD_TEXT, sample);
          render();
        },
        onVoiceChange: (uri) => {
          const preferences = store.updatePreferences({ voiceURI: uri });
          if (!preferences) {
            showToast(t(appState.lang, 'preferencesSaveFailed'));
            return;
          }
          appState.preferences = preferences;
          appState.readAloud.selectedVoiceURI = uri;
          appState.readAloud.errorNotice = '';
          if (appState.readAloud.ttsState !== 'idle') {
            speechPlayer.stop();
            appState.readAloud.ttsState = 'idle';
            render();
          }
        },
        onRateChange: (rate) => {
          const preferences = store.updatePreferences({ speechRate: rate });
          if (!preferences) {
            showToast(t(appState.lang, 'preferencesSaveFailed'));
            return;
          }
          appState.preferences = preferences;
          appState.readAloud.rate = rate;
          appState.readAloud.errorNotice = '';
          if (appState.readAloud.ttsState !== 'idle') {
            speechPlayer.stop();
            appState.readAloud.ttsState = 'idle';
            render();
          }
        },
        onPlay: () => {
          const textToRead = appState.readAloud.text.trim();
          if (!textToRead) return;
          appState.readAloud.errorNotice = '';
          speakWithPreferences(textToRead, {
            lang,
            rate: appState.readAloud.rate,
            voiceURI: appState.readAloud.selectedVoiceURI,
            pitch: appState.preferences.speechPitch,
            onState: (nextState) => {
              appState.readAloud.ttsState = nextState;
              if (appState.screen === 'read-aloud') {
                render();
              }
            },
            onError: () => {
              appState.readAloud.ttsState = 'idle';
              appState.readAloud.errorNotice = t(lang, 'ttsErrorNotice');
              if (appState.screen === 'read-aloud') {
                render();
              }
            }
          });
        },
        onPause: () => {
          speechPlayer.pause();
        },
        onResume: () => {
          speechPlayer.resume();
        },
        onStop: () => {
          appState.readAloud.errorNotice = '';
          speechPlayer.stop();
        }
      });

    case 'help':
      return renderHelpScreen({
        lang,
        selectedTopicId: appState.help.selectedTopicId,
        isReadingTopic: appState.help.isReadingTopic,
        onSelectTopic: (topicId) => {
          speechPlayer.stop();
          appState.help.isReadingTopic = false;
          navigateTo('help', { topicId });
        },
        onBackTopic: () => {
          speechPlayer.stop();
          appState.help.isReadingTopic = false;
          navigateTo('help', { topicId: null });
        },
        onHearTopic: (topic) => {
          const fullText = `${topic.title} ${topic.steps.join(' ')}`;
          speakWithPreferences(fullText, {
            lang,
            onState: (nextState) => {
              appState.help.isReadingTopic = nextState === 'speaking';
              if (appState.screen === 'help') {
                render();
              }
            }
          });
        },
        onStopReading: () => {
          speechPlayer.stop();
          appState.help.isReadingTopic = false;
          render();
        },
        onOpenFeature: (targetScreen) => {
          if (targetScreen === 'voice') {
            startVoiceSession();
          } else {
            navigateTo(targetScreen);
          }
        },
        onReplayWelcome: () => navigateTo('welcome')
      });

    case 'home':
    default:
      return renderHomeScreen({
        lang,
        onStartVoice: startVoiceSession
      });
  }
}

function render() {
  syncDocumentLanguage();
  renderChrome();
  const screenView = renderCurrentScreen();
  mainEl.innerHTML = screenView.html;
  screenView.mount?.(mainEl);
}

// Browser Back / Forward hash navigation
window.addEventListener('hashchange', () => {
  const parsed = parseHashRoute(window.location.hash);
  if (!parsed) {
    const fallback = store.isOnboarded() ? 'home' : 'welcome';
    navigateTo(fallback, { replace: true });
    return;
  }
  if (parsed.screen === 'voice' && appState.screen !== 'voice') {
    resetVoiceState({ micState: 'idle', preserveTranscript: Boolean(appState.voice.transcript) });
  }
  navigateTo(parsed.screen, {
    fromHashChange: true,
    topicId: parsed.topicId
  });
});

function showReminderAlert(reminder) {
  if (!alertRoot || !reminder || activeAlertReminderId) return;

  const lang = appState.lang;
  const triggerEl = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  activeAlertReminderId = reminder.id;

  const friendlyDate = formatAppDate(reminder.date, lang);
  const friendlyTime = formatAppTime(reminder.time);
  const spokenText = t(lang, 'reminderAlertSpoken')
    .replace('{title}', reminder.title)
    .replace('{time}', friendlyTime);

  const handleAlertKeydown = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeAlert({ restoreFocus: true });
      return;
    }
    if (e.key !== 'Tab') return;
    const focusables = getFocusableElements(alertRoot);
    if (!focusables.length) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (e.shiftKey) {
      if (document.activeElement === first || !alertRoot.contains(document.activeElement)) {
        e.preventDefault();
        last.focus();
      }
    } else if (document.activeElement === last || !alertRoot.contains(document.activeElement)) {
      e.preventDefault();
      first.focus();
    }
  };

  const closeAlert = ({ restoreFocus = true } = {}) => {
    alertRoot.removeEventListener('keydown', handleAlertKeydown);
    alertRoot.hidden = true;
    alertRoot.innerHTML = '';
    activeAlertClose = null;
    activeAlertReminderId = null;
    if (restoreFocus && triggerEl && document.contains(triggerEl)) {
      triggerEl.focus();
    }
    setTimeout(checkDueReminders, 200);
  };

  activeAlertClose = closeAlert;
  alertRoot.hidden = false;
  alertRoot.innerHTML = `
    <div class="modal-card" role="alertdialog" aria-modal="true" aria-labelledby="reminder-alert-title" aria-describedby="reminder-alert-body">
      <div class="screen-top-bar" style="margin-bottom:16px;">
        <div style="display:flex;align-items:center;gap:10px;">
          <span class="status-badge upcoming" aria-hidden="true">${icons.bell}</span>
          <h2 id="reminder-alert-title" class="heading-section">${escapeHTML(t(lang, 'reminderAlertHeading'))}</h2>
        </div>
        <button type="button" id="close-alert-btn" class="btn btn-ghost btn-sm" aria-label="${escapeHTML(t(lang, 'dismissAlertBtn'))}">
          ${icons.x}
        </button>
      </div>

      <div id="reminder-alert-body" class="surface-lavender" style="display:flex;flex-direction:column;gap:10px;margin-bottom:20px;">
        <div class="text-important">${escapeHTML(reminder.title)}</div>
        <div class="reminder-meta">
          <span class="reminder-meta-item">${icons.calendar}<span>${escapeHTML(friendlyDate)}</span></span>
          <span class="reminder-meta-item">${icons.clock}<span>${escapeHTML(friendlyTime)}</span></span>
        </div>
      </div>

      <div style="display:flex;flex-direction:column;gap:10px;">
        <button type="button" id="alert-complete-btn" class="btn btn-success btn-full">
          ${icons.check}
          <span>${escapeHTML(t(lang, 'markComplete'))}</span>
        </button>
        <button type="button" id="alert-dismiss-btn" class="btn btn-secondary btn-full">
          <span>${escapeHTML(t(lang, 'dismissAlertBtn'))}</span>
        </button>
      </div>
    </div>
  `;

  alertRoot.addEventListener('keydown', handleAlertKeydown);
  alertRoot.querySelector('#close-alert-btn')?.addEventListener('click', () => closeAlert({ restoreFocus: true }));
  alertRoot.querySelector('#alert-dismiss-btn')?.addEventListener('click', () => closeAlert({ restoreFocus: true }));
  alertRoot.querySelector('#alert-complete-btn')?.addEventListener('click', () => {
    store.updateReminder(reminder.id, { completed: true });
    closeAlert({ restoreFocus: true });
    if (appState.screen === 'reminders') {
      render();
    }
  });

  alertRoot.querySelector('#alert-complete-btn')?.focus();
  announce(spokenText);

  const isActivelyListening = appState.screen === 'voice' && appState.voice.micState === 'listening';
  if (!isActivelyListening && appState.preferences.spokenReminderAlerts) {
    speakWithPreferences(spokenText, { lang });
  }
}

function checkDueReminders() {
  const overdueHistoryUpdated = store.recordOverdueReminders(new Date());
  if (overdueHistoryUpdated && appState.screen === 'history') {
    render();
  }
  if (!appState.preferences.reminderNotifications) return;
  if (activeAlertReminderId) return;
  const due = findDueReminders(store.getReminders(), new Date());
  if (!due.length) return;

  const nextDue = due[0];
  store.markReminderNotified(nextDue.id);
  showReminderAlert(nextDue);
  if (appState.screen === 'reminders') {
    render();
  }
}

// Global keyboard accessibility (Escape closes modals or cancels voice)
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (activeAlertClose) {
      activeAlertClose({ restoreFocus: true });
      return;
    }
    if (activeModalClose) {
      activeModalClose({ restoreFocus: true });
      return;
    }
    if (appState.screen === 'voice') {
      voiceRecognizer.abort();
      speechPlayer.stop();
      resetVoiceState({ preserveTranscript: false });
      navigateTo('home');
    }
  }
});

if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  window.speechSynthesis.onvoiceschanged = () => {
    refreshVoices();
    if (appState.screen === 'read-aloud') {
      render();
    }
  };
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      checkDueReminders();
    }
  });
}

if (typeof window !== 'undefined') {
  window.addEventListener('focus', checkDueReminders);
  setInterval(checkDueReminders, 15000);
}

function initApp() {
  const initialRoute = parseHashRoute(window.location.hash);
  let targetScreen = store.isOnboarded() ? 'home' : 'welcome';
  let targetTopicId = null;

  if (initialRoute) {
    if (store.isOnboarded() || initialRoute.screen === 'welcome' || initialRoute.screen === 'language') {
      targetScreen = initialRoute.screen;
      targetTopicId = initialRoute.topicId;
    }
  }

  if (targetScreen === 'message-review' && !appState.messageReview.draft) {
    targetScreen = store.isOnboarded() ? 'home' : 'welcome';
  }

  if (targetScreen === 'reminder-review' && !appState.reminderReview.draft) {
    targetScreen = store.isOnboarded() ? 'home' : 'welcome';
  }

  if (targetScreen === 'voice') {
    resetVoiceState({ micState: 'idle', preserveTranscript: false });
  }

  appState.screen = targetScreen;
  appState.help.selectedTopicId = targetScreen === 'help' ? targetTopicId : null;
  syncBrowserHash(targetScreen, { replace: true, topicId: appState.help.selectedTopicId });
  render();
  checkDueReminders();
}

initApp();
