import { LANGUAGES, getLangMeta, t } from './i18n.js';
import { icons } from './icons.js';
import { store } from './store.js';
import { escapeHTML, formatFriendlyDate, formatTime12h } from './utils.js';
import {
  isSpeechRecognitionSupported,
  speechPlayer,
  voiceRecognizer
} from './speech.js';
import { parseVoiceCommand } from './intentParser.js';

import { renderWelcomeScreen } from './screens/welcome.js';
import { renderLanguageScreen } from './screens/language.js';
import { renderHomeScreen } from './screens/home.js';
import { renderVoiceScreen } from './screens/voice.js';
import { renderMessageReviewScreen } from './screens/messageReview.js';
import { renderRemindersScreen, renderReminderModal } from './screens/reminders.js';
import { renderReadAloudScreen } from './screens/readAloud.js';
import { renderHelpScreen } from './screens/help.js';

const VALID_SCREENS = new Set([
  'welcome',
  'language',
  'home',
  'voice',
  'message-review',
  'reminders',
  'read-aloud',
  'help'
]);

const SESSION_KEYS = {
  DRAFT: 'sahaj_session_message_draft',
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
const initialReadText = readSessionJSON(SESSION_KEYS.READ_ALOUD_TEXT, '');

const appState = {
  lang: store.getLanguage(),
  screen: store.isOnboarded() ? 'home' : 'welcome',
  previousScreen: 'home',

  // Voice assistant state
  voice: {
    micState: 'idle',
    transcript: '',
    statusText: '',
    errorNotice: '',
    assistantReply: '',
    createdReminder: null,
    showFallback: !isSpeechRecognitionSupported(),
    hasProcessedCurrentSession: false
  },

  // Message review state
  messageReview: {
    draft: initialDraft,
    isEditing: false,
    isSent: false
  },

  // Read aloud state
  readAloud: {
    text: typeof initialReadText === 'string' ? initialReadText : '',
    ttsState: 'idle',
    errorNotice: '',
    voices: [],
    selectedVoiceURI: '',
    rate: 0.98
  },

  // Help state
  help: {
    selectedTopicId: null,
    isReadingTopic: false
  }
};

const headerEl = document.getElementById('app-header');
const mainEl = document.getElementById('main-content');
const navEl = document.getElementById('bottom-nav');
const modalRoot = document.getElementById('modal-root');
const announcerEl = document.getElementById('sr-announcer');
const toastContainer = document.getElementById('toast-container');
const skipLink = document.getElementById('skip-link');

let toastTimer = null;
let processingTimer = null;
let stopFallbackTimer = null;
let voiceSessionToken = 0;
let activeModalClose = null;

function announce(message) {
  if (!announcerEl) return;
  announcerEl.textContent = '';
  requestAnimationFrame(() => {
    announcerEl.textContent = message;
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

function setLanguage(langId, { notify = false, speakFeedback = false } = {}) {
  appState.lang = langId;
  appState.readAloud.selectedVoiceURI = '';
  store.setLanguage(langId);
  syncDocumentLanguage();

  if (notify) {
    const msg = t(langId, 'langChangedToast');
    showToast(msg);
    announce(msg);
  }
  if (speakFeedback) {
    speechPlayer.speak(t(langId, 'langChangedToast'), { lang: langId });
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
    </div>
  `;

  headerEl.querySelector('#header-brand-btn')?.addEventListener('click', () => {
    navigateTo('home');
  });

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

  const activeNavId = ['reminders', 'help'].includes(appState.screen) ? appState.screen : 'home';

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
  appState.voice.assistantReply = '';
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
      if (errCode === 'not-allowed' || errCode === 'service-not-allowed') {
        appState.voice.errorNotice = t(appState.lang, 'micDeniedNotice');
        appState.voice.showFallback = true;
      } else if (errCode === 'no-speech') {
        appState.voice.errorNotice = t(appState.lang, 'noSpeechNotice');
      } else if (errCode === 'unsupported') {
        appState.voice.errorNotice = t(appState.lang, 'speechUnsupportedNotice');
        appState.voice.showFallback = true;
      } else {
        appState.voice.errorNotice = t(appState.lang, 'noSpeechNotice');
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
  processingTimer = setTimeout(() => {
    if (token !== voiceSessionToken || appState.screen !== 'voice') return;

    const parsed = parseVoiceCommand(cleanText, appState.lang);

    if (parsed.intent === 'prepare_message') {
      const draft = {
        recipient: parsed.recipient,
        message: parsed.message
      };
      appState.messageReview = {
        draft,
        isEditing: false,
        isSent: false
      };
      writeSessionJSON(SESSION_KEYS.DRAFT, draft);
      navigateTo('message-review');
      return;
    }

    if (parsed.intent === 'create_reminder') {
      const created = store.addReminder({
        title: parsed.title,
        date: parsed.date,
        time: parsed.time
      });
      const friendlyWhen = `${formatFriendlyDate(created.date, appState.lang)}, ${formatTime12h(created.time)}`;
      const confirmText = `${t(appState.lang, 'voiceCreatedReminderPrefix')} ${created.title} (${friendlyWhen}).`;

      appState.voice.micState = 'success';
      appState.voice.statusText = t(appState.lang, 'successStatus');
      appState.voice.assistantReply = confirmText;
      appState.voice.createdReminder = created;
      render();
      speechPlayer.speak(confirmText, { lang: appState.lang });
      return;
    }

    if (parsed.intent === 'read_aloud') {
      if (parsed.text) {
        appState.readAloud.text = parsed.text;
        writeSessionJSON(SESSION_KEYS.READ_ALOUD_TEXT, parsed.text);
      }
      navigateTo('read-aloud');
      return;
    }

    if (parsed.intent === 'open_reminders') {
      navigateTo('reminders');
      return;
    }

    if (parsed.intent === 'open_help') {
      appState.help.selectedTopicId = null;
      navigateTo('help', { topicId: null });
      return;
    }

    if (parsed.intent === 'change_language') {
      setLanguage(parsed.targetLang, { notify: true, speakFeedback: true });
      appState.voice.micState = 'success';
      appState.voice.statusText = t(appState.lang, 'successStatus');
      appState.voice.assistantReply = t(appState.lang, 'langChangedToast');
      render();
      return;
    }

    if (parsed.intent === 'answer') {
      appState.voice.micState = 'success';
      appState.voice.statusText = t(appState.lang, 'successStatus');
      appState.voice.assistantReply = parsed.reply;
      render();
      speechPlayer.speak(parsed.reply, { lang: appState.lang });
      return;
    }

    appState.voice.micState = 'error';
    appState.voice.statusText = t(appState.lang, 'errorStatus');
    appState.voice.assistantReply = t(appState.lang, 'unrecognizedResponse');
    appState.voice.showFallback = true;
    render();
    speechPlayer.speak(t(appState.lang, 'unrecognizedResponse'), { lang: appState.lang });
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
      requestAnimationFrame(() => {
        if (triggerEl && document.contains(triggerEl)) {
          triggerEl.focus();
        } else {
          const fallbackEl = mainEl.querySelector(fallbackSelector);
          fallbackEl?.focus();
        }
      });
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
    onSave: ({ title, date, time }) => {
      if (existingReminder) {
        store.updateReminder(existingReminder.id, { title, date, time });
        showToast(t(appState.lang, 'reminderUpdatedToast'));
      } else {
        store.addReminder({ title, date, time });
        showToast(t(appState.lang, 'reminderAddedToast'));
      }
      close({ restoreFocus: false });
      render();
      requestAnimationFrame(() => {
        mainEl.querySelector(fallbackSelector)?.focus();
      });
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
        onBack: () => {
          speechPlayer.stop();
          if (appState.previousScreen === 'voice' && window.history.length > 1) {
            window.history.back();
          } else {
            navigateTo('voice');
          }
        },
        onToggleEdit: (editing) => {
          appState.messageReview.isEditing = editing;
          render();
        },
        onSaveEdit: (updatedDraft) => {
          appState.messageReview.draft = updatedDraft;
          appState.messageReview.isEditing = false;
          writeSessionJSON(SESSION_KEYS.DRAFT, updatedDraft);
          render();
        },
        onListen: () => {
          const d = appState.messageReview.draft;
          if (d) {
            speechPlayer.speak(`${d.recipient}: ${d.message}`, { lang });
          }
        },
        onSendConfirm: () => {
          const d = appState.messageReview.draft;
          if (!d) return;
          store.recordSimulatedMessage(d);
          appState.messageReview.isSent = true;
          writeSessionJSON(SESSION_KEYS.DRAFT, null);
          render();
          const spoken = t(lang, 'messageSentSpoken').replace('{recipient}', d.recipient);
          speechPlayer.speak(spoken, { lang });
        },
        onCancel: () => {
          speechPlayer.stop();
          appState.messageReview.draft = null;
          appState.messageReview.isEditing = false;
          appState.messageReview.isSent = false;
          writeSessionJSON(SESSION_KEYS.DRAFT, null);
          navigateTo('home');
        },
        onBackHome: () => {
          speechPlayer.stop();
          appState.messageReview.draft = null;
          appState.messageReview.isEditing = false;
          appState.messageReview.isSent = false;
          writeSessionJSON(SESSION_KEYS.DRAFT, null);
          navigateTo('home');
        }
      });

    case 'reminders':
      return renderRemindersScreen({
        lang,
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
          const deleted = store.deleteReminder(id);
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
        }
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
          appState.readAloud.selectedVoiceURI = uri;
          appState.readAloud.errorNotice = '';
          if (appState.readAloud.ttsState !== 'idle') {
            speechPlayer.stop();
            appState.readAloud.ttsState = 'idle';
            render();
          }
        },
        onRateChange: (rate) => {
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
          speechPlayer.speak(textToRead, {
            lang,
            rate: appState.readAloud.rate,
            voiceURI: appState.readAloud.selectedVoiceURI,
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
          speechPlayer.speak(fullText, {
            lang,
            rate: 0.92,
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

// Global keyboard accessibility (Escape closes modals or cancels voice)
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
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

  if (targetScreen === 'voice') {
    resetVoiceState({ micState: 'idle', preserveTranscript: false });
  }

  appState.screen = targetScreen;
  appState.help.selectedTopicId = targetScreen === 'help' ? targetTopicId : null;
  syncBrowserHash(targetScreen, { replace: true, topicId: appState.help.selectedTopicId });
  render();
}

initApp();
