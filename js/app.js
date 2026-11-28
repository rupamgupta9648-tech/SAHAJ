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

const appState = {
  lang: store.getLanguage(),
  screen: store.isOnboarded() ? 'home' : 'welcome',
  previousScreen: 'home',

  // Voice assistant state
  voice: {
    micState: 'listening',
    transcript: '',
    statusText: '',
    errorNotice: '',
    assistantReply: '',
    createdReminder: null,
    showFallback: !isSpeechRecognitionSupported()
  },

  // Message review state
  messageReview: {
    draft: null,
    isEditing: false,
    isSent: false
  },

  // Read aloud state
  readAloud: {
    text: '',
    ttsState: 'idle',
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
      navigateTo(target);
    });
  });
}

function navigateTo(screen, { focusMain = true } = {}) {
  clearTimeout(processingTimer);
  if (appState.screen === 'voice' && screen !== 'voice') {
    voiceRecognizer.abort();
  }
  if (appState.screen === 'read-aloud' && screen !== 'read-aloud') {
    speechPlayer.stop();
    appState.readAloud.ttsState = 'idle';
  }
  if (appState.screen === 'help' && screen !== 'help') {
    speechPlayer.stop();
    appState.help.isReadingTopic = false;
  }

  if (appState.screen !== screen) {
    appState.previousScreen = appState.screen;
  }
  appState.screen = screen;
  render();

  if (focusMain) {
    const h1 = mainEl.querySelector('h1');
    if (h1) {
      h1.setAttribute('tabindex', '-1');
      h1.focus({ preventScroll: true });
    }
  }
}

function startVoiceSession() {
  speechPlayer.stop();
  appState.voice = {
    micState: isSpeechRecognitionSupported() ? 'listening' : 'error',
    transcript: '',
    statusText: isSpeechRecognitionSupported()
      ? t(appState.lang, 'listeningStatus')
      : t(appState.lang, 'errorStatus'),
    errorNotice: isSpeechRecognitionSupported() ? '' : t(appState.lang, 'speechUnsupportedNotice'),
    assistantReply: '',
    createdReminder: null,
    showFallback: !isSpeechRecognitionSupported()
  };

  navigateTo('voice');

  if (isSpeechRecognitionSupported()) {
    beginListening();
  }
}

function beginListening() {
  voiceRecognizer.abort();
  appState.voice.micState = 'listening';
  appState.voice.statusText = t(appState.lang, 'listeningStatus');
  appState.voice.errorNotice = '';
  appState.voice.assistantReply = '';
  appState.voice.createdReminder = null;
  render();

  voiceRecognizer.start({
    lang: appState.lang,
    onInterim: (text) => {
      appState.voice.transcript = text;
      const box = mainEl.querySelector('.transcript-box');
      if (box) {
        box.innerHTML = `<p class="transcript-text">“${escapeHTML(text)}”</p>`;
      }
    },
    onFinal: (finalText) => {
      if (appState.screen !== 'voice') return;
      const candidate = (finalText || appState.voice.transcript || '').trim();
      if (!candidate) {
        appState.voice.micState = 'error';
        appState.voice.statusText = t(appState.lang, 'errorStatus');
        appState.voice.errorNotice = t(appState.lang, 'noSpeechNotice');
        render();
        return;
      }
      processVoiceCommand(candidate);
    },
    onError: (errCode) => {
      if (appState.screen !== 'voice') return;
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

function processVoiceCommand(rawText) {
  const cleanText = (rawText || '').trim();
  if (!cleanText) return;

  appState.voice.transcript = cleanText;
  appState.voice.micState = 'processing';
  appState.voice.statusText = t(appState.lang, 'processingStatus');
  appState.voice.errorNotice = '';
  appState.voice.assistantReply = '';
  render();

  clearTimeout(processingTimer);
  processingTimer = setTimeout(() => {
    const parsed = parseVoiceCommand(cleanText, appState.lang);

    if (parsed.intent === 'prepare_message') {
      appState.messageReview = {
        draft: {
          recipient: parsed.recipient,
          message: parsed.message
        },
        isEditing: false,
        isSent: false
      };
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
      navigateTo('help');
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

function openReminderModal(existingReminder = null) {
  modalRoot.hidden = false;
  const close = () => {
    modalRoot.hidden = true;
    modalRoot.innerHTML = '';
  };

  const view = renderReminderModal({
    lang: appState.lang,
    initialReminder: existingReminder,
    onClose: close,
    onSpeakInstead: () => {
      close();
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
      close();
      render();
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
        onBack: () => navigateTo('home'),
        onMicTap: () => {
          if (appState.voice.micState === 'listening') {
            voiceRecognizer.stop();
          } else {
            beginListening();
          }
        },
        onStopListening: () => {
          voiceRecognizer.stop();
          if (appState.voice.transcript.trim()) {
            processVoiceCommand(appState.voice.transcript);
          }
        },
        onRetry: () => beginListening(),
        onCancel: () => {
          voiceRecognizer.abort();
          speechPlayer.stop();
          navigateTo('home');
        },
        onToggleFallback: () => {
          appState.voice.showFallback = !appState.voice.showFallback;
          render();
        },
        onSubmitText: (text) => {
          voiceRecognizer.abort();
          processVoiceCommand(text);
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
        onBack: () => navigateTo('voice'),
        onToggleEdit: (editing) => {
          appState.messageReview.isEditing = editing;
          render();
        },
        onSaveEdit: (updatedDraft) => {
          appState.messageReview.draft = updatedDraft;
          appState.messageReview.isEditing = false;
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
          render();
          const spoken = t(lang, 'messageSentSpoken').replace('{recipient}', d.recipient);
          speechPlayer.speak(spoken, { lang });
        },
        onCancel: () => {
          speechPlayer.stop();
          navigateTo('home');
        },
        onBackHome: () => {
          speechPlayer.stop();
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
        },
        onClearText: () => {
          speechPlayer.stop();
          appState.readAloud.text = '';
          appState.readAloud.ttsState = 'idle';
          render();
        },
        onLoadSample: () => {
          speechPlayer.stop();
          appState.readAloud.text = t(lang, 'sampleReadText');
          appState.readAloud.ttsState = 'idle';
          render();
        },
        onVoiceChange: (uri) => {
          appState.readAloud.selectedVoiceURI = uri;
        },
        onRateChange: (rate) => {
          appState.readAloud.rate = rate;
        },
        onPlay: () => {
          const textToRead = appState.readAloud.text.trim();
          if (!textToRead) return;
          speechPlayer.speak(textToRead, {
            lang,
            rate: appState.readAloud.rate,
            voiceURI: appState.readAloud.selectedVoiceURI,
            onState: (nextState) => {
              appState.readAloud.ttsState = nextState;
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
          appState.help.selectedTopicId = topicId;
          appState.help.isReadingTopic = false;
          render();
        },
        onBackTopic: () => {
          speechPlayer.stop();
          appState.help.selectedTopicId = null;
          appState.help.isReadingTopic = false;
          render();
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

// Global keyboard accessibility (Escape closes modals or cancels voice)
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (!modalRoot.hidden) {
      modalRoot.hidden = true;
      modalRoot.innerHTML = '';
      return;
    }
    if (appState.screen === 'voice') {
      voiceRecognizer.abort();
      speechPlayer.stop();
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

render();
