/**
 * Complete multilingual dictionary for SAHAJ:
 * - en: English
 * - hi: Hindi (Devanagari)
 * - hinglish: Friendly Hinglish (Hindi + English)
 */
export const LANGUAGES = [
  {
    id: 'hi',
    shortLabel: 'हिन्दी',
    title: 'Hindi',
    nativeLabel: 'हिन्दी',
    description: 'अपनी भाषा में बात करें।',
    speechLang: 'hi-IN',
    htmlLang: 'hi'
  },
  {
    id: 'en',
    shortLabel: 'English',
    title: 'English',
    nativeLabel: '',
    description: 'Speak with SAHAJ in English.',
    speechLang: 'en-IN',
    htmlLang: 'en'
  },
  {
    id: 'hinglish',
    shortLabel: 'Hinglish',
    title: 'Hinglish',
    nativeLabel: '',
    description: 'Speak naturally using Hindi and English together.',
    speechLang: 'hi-IN',
    htmlLang: 'en'
  }
];

export const translations = {
  en: {
    brandName: 'SAHAJ',
    tagline: 'Your Voice. Your Language. Your Independence.',
    skipToMain: 'Skip to main content',
    back: 'Back',
    cancel: 'Cancel',
    save: 'Save Changes',
    close: 'Close',
    retry: 'Try Again',
    done: 'Done',

    // Welcome
    welcomeHeading: 'Technology made simple for everyone.',
    welcomeSupport: 'Speak naturally. Complete everyday tasks. Stay independent.',
    getStarted: 'Get Started',

    // Language Selection
    langHeading: 'Choose Your Language',
    langSupport: 'Which language would you like to speak with SAHAJ?',
    continueBtn: 'Continue',
    langChangedToast: 'Language changed to English.',

    // Home (strictly minimal)
    greetingHello: 'Namaste!',
    greetingPrompt: 'How can I help you today?',
    micTapAndSpeak: 'Tap and speak.',
    micLangHint: 'Hindi, English or Hinglish.',
    micAriaIdle: 'Tap microphone and speak',

    // Bottom Nav (3 items only)
    navHome: 'Home',
    navReminders: 'Reminders',
    navHelp: 'Help',

    // Voice Assistant
    listeningHeading: "I'm listening...",
    listeningSupport: 'Speak naturally in your preferred language.',
    listeningStatus: 'Listening to your voice...',
    processingStatus: 'Understanding your request...',
    successStatus: 'Got it!',
    errorStatus: 'I could not hear clearly.',
    transcriptPlaceholder: 'Your spoken words will appear here...',
    stopListening: 'Stop Listening',
    typeInsteadToggle: 'Prefer typing or trying a sample phrase?',
    typeCommandLabel: 'Type your request',
    typeCommandPlaceholder: 'For example: Remind me to take medicine at 8 PM today',
    runCommandBtn: 'Continue',
    samplesTitle: 'Try a sample voice command:',
    samplePhrases: [
      'Send a message to my daughter that I will be home in the evening.',
      'Remind me to take medicine at 8 PM today.',
      'Read text aloud.',
      'What time is it?'
    ],
    speechUnsupportedNotice: 'Live browser speech recognition is not supported on this browser or microphone access is unavailable. You can type your request or try a sample phrase below.',
    micDeniedNotice: 'Microphone permission was not granted. Please allow microphone access in your browser, or type your request below.',
    micUnavailableNotice: 'I could not access a microphone. Check that one is connected and allowed in your browser, or type your request below.',
    speechNetworkNotice: 'The browser speech service could not be reached. Check your connection or type your request below.',
    noSpeechNotice: 'I did not catch any speech. Please tap Try Again and speak a little closer to the microphone.',
    speechStartFailedNotice: 'I could not start voice recognition. Please try again or type your request below.',
    unrecognizedResponse: 'I heard you, and I want to make sure I help properly. You can ask me to send a message, set a reminder, or read text aloud.',
    openReadAloudQuick: 'Open Read Text Aloud',
    openRemindersQuick: 'View Reminders',

    // Message Review
    reviewHeading: 'Review Your Message',
    reviewSupport: 'Please check the message before sending.',
    simulatedMessageBanner: 'Simulated Preview: SAHAJ prepares messages locally for demonstration and never sends an external SMS or WhatsApp without your approval and integration.',
    labelTo: 'To',
    labelYourMessage: 'Your Message',
    reviewPrompt: 'SAHAJ has prepared this message. Would you like to send it?',
    yesSendMessage: 'Yes, Send Message',
    editMessage: 'Edit Message',
    listenMessage: 'Listen to Message',
    messageSentTitle: 'Message Confirmed (Simulated)',
    messageSentBody: 'Your message to {recipient} has been confirmed in this demonstration. External SMS/WhatsApp delivery is not connected.',
    messageSentSpoken: 'Your message to {recipient} has been confirmed in demo mode.',
    backToHome: 'Back to Home',
    editRecipientLabel: 'Recipient',
    editMessageLabel: 'Message Text',

    // Reminders
    remindersHeading: 'Your Reminders',
    remindersSupport: 'Never forget an important task.',
    addReminderBtn: '+ Add Reminder',
    emptyRemindersTitle: 'No reminders yet.',
    emptyRemindersSubtitle: 'Tell SAHAJ what you need to remember.',
    speakReminderBtn: 'Speak a Reminder',
    statusUpcoming: 'Upcoming',
    statusOverdue: 'Overdue',
    statusCompleted: 'Completed',
    markComplete: 'Mark Completed',
    markUpcoming: 'Mark Upcoming',
    editBtn: 'Edit',
    deleteBtn: 'Delete',
    undoBtn: 'Undo',
    confirmDeleteReminder: 'Delete the reminder "{title}"?',
    reminderDeletedToast: 'Reminder deleted.',
    reminderAddedToast: 'Reminder saved.',
    reminderUpdatedToast: 'Reminder updated.',
    reminderStorageNote: 'Reminders are saved locally on this device. Visual and spoken alerts work while SAHAJ is open; browser timers cannot guarantee alerts when the app or browser is completely closed.',
    modalAddReminder: 'Add Reminder',
    modalEditReminder: 'Edit Reminder',
    reminderTitleLabel: 'What do you want to remember?',
    reminderTitlePlaceholder: 'e.g., Take Medicine',
    reminderDateLabel: 'Date',
    reminderTimeLabel: 'Time',
    todayLabel: 'Today',
    tomorrowLabel: 'Tomorrow',
    voiceCreatedReminderPrefix: 'Reminder saved:',
    voiceReminderActionView: 'View Reminders',

    // Smart Reminders: Clarification, Review, Validation, Alerts
    clarifyReminderHeading: 'One more detail...',
    clarifyAskTitle: 'What would you like me to remind you about?',
    clarifyAskDate: 'Which date should I set "{title}" for — today, tomorrow, or a specific date?',
    clarifyAskTime: 'What time should I remind you to "{title}" on {date}?',
    clarifyAskDateTime: 'When should I remind you about "{title}"? Please say the date and time.',
    clarifyAskAll: 'Please tell me what you want to remember, along with the date and time.',
    clarifyHintChipsTitle: 'Quick examples you can tap or say:',
    clarifySamplePhrases: [
      'Today at 8 PM',
      'Tomorrow at 9 AM',
      'Take medicine',
      'In 15 minutes'
    ],
    reminderValidationMissingTitle: 'Please enter what you want to remember.',
    reminderValidationInvalidDate: 'Please enter a valid date.',
    reminderValidationInvalidTime: 'Please enter a valid time (for example, 8:00 PM).',
    reminderValidationPastDatetime: 'That date and time has already passed. Please choose a future date and time.',
    reminderValidationDuplicate: 'You already have this reminder scheduled for the same date and time.',
    reminderReviewHeading: 'Review Your Reminder',
    reminderReviewSupport: 'Please check the details before saving.',
    reminderReviewNotice: 'SAHAJ has not saved this reminder yet. Please review and confirm below.',
    labelReminderTask: 'Reminder',
    labelReminderDate: 'Date',
    labelReminderTime: 'Time',
    listenReminder: 'Listen to Reminder',
    reminderReviewPrompt: 'Would you like to save this reminder?',
    yesSaveReminder: 'Yes, Save Reminder',
    editReminderBtn: 'Edit Reminder',
    reminderSavedTitle: 'Reminder Confirmed & Saved',
    reminderSavedBody: 'Your reminder "{title}" is saved for {when}.',
    reminderSavedSpoken: 'Reminder saved for {when}: {title}.',
    reminderReviewSpoken: 'Reminder for {title}, on {date} at {time}.',
    reminderAlertHeading: 'Reminder Alert',
    reminderAlertSpoken: 'Reminder: {title}. Scheduled for {time}.',
    dismissAlertBtn: 'Dismiss',

    // Read Text Aloud
    readAloudHeading: 'Read Text Aloud',
    readAloudSupport: 'Let SAHAJ read information for you.',
    readAloudPlaceholder: 'Paste or enter the text you want SAHAJ to read...',
    charactersLabel: 'characters',
    clearText: 'Clear Text',
    voiceSelectLabel: 'Voice & Language',
    speedSelectLabel: 'Reading Speed',
    speedSlow: 'Slow (Comfortable)',
    speedNormal: 'Normal',
    playBtn: 'Play',
    pauseBtn: 'Pause',
    resumeBtn: 'Resume',
    stopBtn: 'Stop',
    speakingIndicator: 'Reading aloud...',
    pausedIndicator: 'Paused',
    ttsUnsupportedNotice: 'Text-to-speech is not supported in this browser.',
    ttsErrorNotice: 'Unable to play speech right now. Please check your device audio or choose another voice.',
    sampleReadTextBtn: 'Load Sample Text',
    sampleReadText: 'Namaste! Welcome to SAHAJ. I can read messages, medicine instructions, or news aloud for you clearly and calmly.',

    // Help
    helpHeading: 'How can I help you?',
    helpSupport: 'Tap any topic for simple step-by-step guidance.',
    hearInstructions: 'Hear Instructions Aloud',
    stopReading: 'Stop Reading',
    replayWelcome: 'View Welcome Guide Again',
    tryFeatureBtn: 'Open This Feature',
    helpTopics: [
      {
        id: 'message',
        title: 'How to send a message.',
        actionScreen: 'voice',
        steps: [
          'Tap the large purple microphone button on the Home screen.',
          'Say who you want to message and what you want to say. For example: "Message my daughter that I will be home in the evening."',
          'SAHAJ will show your message on the Review screen first. Nothing is sent automatically.',
          'Tap "Yes, Send Message" to confirm, or "Edit Message" to make changes.'
        ]
      },
      {
        id: 'reminder',
        title: 'How to set a reminder.',
        actionScreen: 'reminders',
        steps: [
          'Tap the microphone and say: "Remind me to take medicine at 8 PM today."',
          'Or tap "Reminders" at the bottom of the screen and press "+ Add Reminder".',
          'You can edit, complete, or delete any reminder anytime.'
        ]
      },
      {
        id: 'read-aloud',
        title: 'How to read text aloud.',
        actionScreen: 'read-aloud',
        steps: [
          'Say "Read text aloud" after tapping the microphone, or tap "Open This Feature" below.',
          'Paste or type any text into the big white box.',
          'Tap "Play" to hear it. Use "Pause", "Resume", or "Stop" anytime.'
        ]
      },
      {
        id: 'language',
        title: 'How to change language.',
        actionScreen: 'language',
        steps: [
          'Look at the top-right corner of the Home screen.',
          'Tap हिन्दी, English, or Hinglish.',
          'SAHAJ will immediately update the screen and voice language.'
        ]
      },
      {
        id: 'microphone',
        title: 'How to use the microphone.',
        actionScreen: 'voice',
        steps: [
          'Tap the big purple circle in the centre of the Home screen.',
          'Wait for "I\'m listening..." and speak in a calm, natural voice.',
          'Tap "Stop Listening" when finished, or "Cancel" anytime to go back.'
        ]
      }
    ]
  },

  hi: {
    brandName: 'SAHAJ',
    tagline: 'आपकी आवाज़। आपकी भाषा। आपकी आत्मनिर्भरता।',
    skipToMain: 'मुख्य सामग्री पर जाएँ',
    back: 'वापस',
    cancel: 'रद्द करें',
    save: 'बदलाव सहेजें',
    close: 'बंद करें',
    retry: 'फिर से कोशिश करें',
    done: 'हो गया',

    welcomeHeading: 'हर किसी के लिए सरल तकनीक।',
    welcomeSupport: 'सहजता से बोलें। रोज़मर्रा के काम करें। आत्मनिर्भर रहें।',
    getStarted: 'शुरू करें',

    langHeading: 'अपनी भाषा चुनें',
    langSupport: 'आप SAHAJ से किस भाषा में बात करना चाहेंगे?',
    continueBtn: 'आगे बढ़ें',
    langChangedToast: 'भाषा हिन्दी में बदल दी गई है।',

    greetingHello: 'नमस्ते!',
    greetingPrompt: 'आज मैं आपकी क्या मदद कर सकता हूँ?',
    micTapAndSpeak: 'टैप करें और बोलें।',
    micLangHint: 'हिन्दी, English या Hinglish।',
    micAriaIdle: 'बोलने के लिए माइक्रोफ़ोन दबाएँ',

    navHome: 'होम',
    navReminders: 'रिमाइंडर',
    navHelp: 'मदद',

    listeningHeading: 'मैं सुन रहा हूँ...',
    listeningSupport: 'अपनी पसंद की भाषा में आराम से बोलें।',
    listeningStatus: 'आपकी आवाज़ सुनी जा रही है...',
    processingStatus: 'आपकी बात समझी जा रही है...',
    successStatus: 'समझ आ गया!',
    errorStatus: 'आवाज़ साफ़ सुनाई नहीं दी।',
    transcriptPlaceholder: 'आपके बोले हुए शब्द यहाँ दिखाई देंगे...',
    stopListening: 'सुनना रोकें',
    typeInsteadToggle: 'टाइप करना चाहते हैं या उदाहरण आज़माएँ?',
    typeCommandLabel: 'अपना अनुरोध लिखें',
    typeCommandPlaceholder: 'उदाहरण: मेरी बेटी को मैसेज भेजो कि मैं शाम को घर आ जाऊंगी।',
    runCommandBtn: 'आगे बढ़ें',
    samplesTitle: 'उदाहरण वाक्य चुनें:',
    samplePhrases: [
      'मेरी बेटी को मैसेज भेजो कि मैं शाम को घर आ जाऊंगी।',
      'आज रात 8 बजे दवाई लेने की याद दिलाना।',
      'कुछ पढ़कर सुनाओ।',
      'अभी कितने बजे हैं?'
    ],
    speechUnsupportedNotice: 'इस ब्राउज़र में लाइव वॉइस पहचान उपलब्ध नहीं है या माइक्रोफ़ोन की अनुमति नहीं है। आप नीचे लिखकर या उदाहरण चुनकर आज़मा सकते हैं।',
    micDeniedNotice: 'माइक्रोफ़ोन की अनुमति नहीं मिली है। कृपया ब्राउज़र में अनुमति दें या नीचे टाइप करें।',
    micUnavailableNotice: 'माइक्रोफ़ोन उपलब्ध नहीं है। कनेक्शन और ब्राउज़र अनुमति जाँचें, या नीचे टाइप करें।',
    speechNetworkNotice: 'ब्राउज़र की वॉइस सेवा से संपर्क नहीं हो सका। इंटरनेट जाँचें या नीचे टाइप करें।',
    noSpeechNotice: 'कोई आवाज़ सुनाई नहीं दी। कृपया "फिर से कोशिश करें" दबाकर थोड़ा पास से बोलें।',
    speechStartFailedNotice: 'वॉइस पहचान शुरू नहीं हो सकी। फिर कोशिश करें या नीचे टाइप करें।',
    unrecognizedResponse: 'मैंने आपकी बात सुनी। आप मुझसे मैसेज भेजने, रिमाइंडर लगाने या लिखा हुआ पढ़कर सुनाने के लिए कह सकते हैं।',
    openReadAloudQuick: 'पढ़कर सुनाओ खोलें',
    openRemindersQuick: 'रिमाइंडर देखें',

    reviewHeading: 'अपना मैसेज जाँचें',
    reviewSupport: 'भेजने से पहले कृपया मैसेज पढ़ लें।',
    simulatedMessageBanner: 'डेमो प्रीव्यू: SAHAJ यह मैसेज केवल दिखाने के लिए तैयार करता है। आपकी अनुमति के बिना कोई असली SMS या WhatsApp नहीं भेजा जाता।',
    labelTo: 'किसको',
    labelYourMessage: 'आपका मैसेज',
    reviewPrompt: 'SAHAJ ने यह मैसेज तैयार किया है। क्या आप इसे भेजना चाहते हैं?',
    yesSendMessage: 'हाँ, मैसेज भेजें',
    editMessage: 'मैसेज बदलें',
    listenMessage: 'मैसेज सुनें',
    messageSentTitle: 'मैसेज कन्फ़र्म हो गया (डेमो)',
    messageSentBody: '{recipient} के लिए आपका मैसेज इस डेमो में सहेज लिया गया है। असली SMS या WhatsApp भेजने के लिए बाहरी सेवा की ज़रूरत होती है।',
    messageSentSpoken: '{recipient} के लिए आपका मैसेज डेमो में कन्फ़र्म हो गया है।',
    backToHome: 'होम पर वापस जाएँ',
    editRecipientLabel: 'प्राप्तकर्ता',
    editMessageLabel: 'मैसेज लिखें',

    remindersHeading: 'आपके रिमाइंडर',
    remindersSupport: 'कोई भी ज़रूरी काम न भूलें।',
    addReminderBtn: '+ नया रिमाइंडर जोड़ें',
    emptyRemindersTitle: 'अभी कोई रिमाइंडर नहीं है।',
    emptyRemindersSubtitle: 'SAHAJ को बताएँ कि आपको क्या याद रखना है।',
    speakReminderBtn: 'बोलकर रिमाइंडर जोड़ें',
    statusUpcoming: 'आने वाला',
    statusOverdue: 'समय बीत गया',
    statusCompleted: 'पूरा हुआ',
    markComplete: 'पूरा करें',
    markUpcoming: 'बाकी रखें',
    editBtn: 'बदलें',
    deleteBtn: 'हटाएँ',
    undoBtn: 'वापस लाएँ',
    confirmDeleteReminder: 'क्या "{title}" रिमाइंडर हटाएँ?',
    reminderDeletedToast: 'रिमाइंडर हटा दिया गया।',
    reminderAddedToast: 'रिमाइंडर सहेजा गया।',
    reminderUpdatedToast: 'रिमाइंडर बदला गया।',
    reminderStorageNote: 'आपके रिमाइंडर इसी डिवाइस में सुरक्षित हैं। SAHAJ खुला रहने पर बोलकर और स्क्रीन पर अलर्ट मिलते हैं; ऐप या ब्राउज़र पूरी तरह बंद होने पर ब्राउज़र टाइमर अलर्ट की गारंटी नहीं दे सकता।',
    modalAddReminder: 'नया रिमाइंडर जोड़ें',
    modalEditReminder: 'रिमाइंडर बदलें',
    reminderTitleLabel: 'आपको क्या याद रखना है?',
    reminderTitlePlaceholder: 'जैसे: दवाई लेना',
    reminderDateLabel: 'तारीख़',
    reminderTimeLabel: 'समय',
    todayLabel: 'आज',
    tomorrowLabel: 'कल',
    voiceCreatedReminderPrefix: 'रिमाइंडर सहेजा गया:',
    voiceReminderActionView: 'रिमाइंडर देखें',

    clarifyReminderHeading: 'एक और जानकारी चाहिए...',
    clarifyAskTitle: 'आपको किस काम के लिए रिमाइंडर लगाना है?',
    clarifyAskDate: '"{title}" के लिए कौन सी तारीख़ रखनी है — आज, कल, या कोई और तारीख़?',
    clarifyAskTime: '{date} को "{title}" के लिए कितने बजे का समय रखना है?',
    clarifyAskDateTime: '"{title}" का रिमाइंडर किस तारीख़ और समय पर लगाना है?',
    clarifyAskAll: 'कृपया बताएँ कि आपको क्या याद रखना है, और किस तारीख़ व समय पर।',
    clarifyHintChipsTitle: 'आप यह बोल सकते हैं या टैप कर सकते हैं:',
    clarifySamplePhrases: [
      'आज रात 8 बजे',
      'कल सुबह 9 बजे',
      'दवाई लेना',
      '15 मिनट बाद'
    ],
    reminderValidationMissingTitle: 'कृपया लिखें या बताएँ कि आपको क्या याद रखना है।',
    reminderValidationInvalidDate: 'कृपया सही तारीख़ चुनें।',
    reminderValidationInvalidTime: 'कृपया सही समय चुनें (जैसे रात 8:00 बजे)।',
    reminderValidationPastDatetime: 'यह तारीख़ और समय बीत चुका है। कृपया आने वाला समय चुनें।',
    reminderValidationDuplicate: 'इसी तारीख़ और समय का यह रिमाइंडर पहले से मौजूद है।',
    reminderReviewHeading: 'अपना रिमाइंडर जाँचें',
    reminderReviewSupport: 'सहेजने से पहले कृपया जानकारी देख लें।',
    reminderReviewNotice: 'SAHAJ ने अभी यह रिमाइंडर सहेजा नहीं है। कृपया नीचे जाँचें और पुष्टि करें।',
    labelReminderTask: 'रिमाइंडर',
    labelReminderDate: 'तारीख़',
    labelReminderTime: 'समय',
    listenReminder: 'रिमाइंडर सुनें',
    reminderReviewPrompt: 'क्या आप यह रिमाइंडर सहेजना चाहते हैं?',
    yesSaveReminder: 'हाँ, रिमाइंडर सहेजें',
    editReminderBtn: 'रिमाइंडर बदलें',
    reminderSavedTitle: 'रिमाइंडर सहेजा गया',
    reminderSavedBody: 'आपका रिमाइंडर "{title}" {when} के लिए सहेज लिया गया है।',
    reminderSavedSpoken: '{when} के लिए रिमाइंडर सहेजा गया: {title}।',
    reminderReviewSpoken: '{title} का रिमाइंडर, {date} को {time} पर।',
    reminderAlertHeading: 'रिमाइंडर अलर्ट',
    reminderAlertSpoken: 'रिमाइंडर: {title}। समय {time} हो गया है।',
    dismissAlertBtn: 'बंद करें',

    readAloudHeading: 'लिखा हुआ पढ़कर सुनाओ',
    readAloudSupport: 'SAHAJ को जानकारी आपके लिए पढ़ने दें।',
    readAloudPlaceholder: 'वह टेक्स्ट यहाँ लिखें या पेस्ट करें जिसे SAHAJ पढ़कर सुनाए...',
    charactersLabel: 'अक्षर',
    clearText: 'टेक्स्ट साफ़ करें',
    voiceSelectLabel: 'आवाज़ और भाषा',
    speedSelectLabel: 'पढ़ने की गति',
    speedSlow: 'धीमी (आरामदायक)',
    speedNormal: 'सामान्य',
    playBtn: 'शुरू करें',
    pauseBtn: 'रोकें',
    resumeBtn: 'जारी रखें',
    stopBtn: 'बंद करें',
    speakingIndicator: 'पढ़कर सुनाया जा रहा है...',
    pausedIndicator: 'रुका हुआ',
    ttsUnsupportedNotice: 'इस ब्राउज़र में टेक्स्ट-टू-स्पीच उपलब्ध नहीं है।',
    ttsErrorNotice: 'अभी आवाज़ चलाने में समस्या आ रही है। कृपया डिवाइस की आवाज़ जाँचें या दूसरी आवाज़ चुनें।',
    sampleReadTextBtn: 'उदाहरण टेक्स्ट भरें',
    sampleReadText: 'नमस्ते! SAHAJ में आपका स्वागत है। मैं आपके लिए मैसेज, दवाई की जानकारी या कोई भी लेख साफ़ आवाज़ में पढ़कर सुना सकता हूँ।',

    helpHeading: 'मैं आपकी क्या मदद कर सकता हूँ?',
    helpSupport: 'आसान चरण देखने के लिए किसी भी विषय पर टैप करें।',
    hearInstructions: 'निर्देश बोलकर सुनें',
    stopReading: 'पढ़ना बंद करें',
    replayWelcome: 'परिचय स्क्रीन फिर से देखें',
    tryFeatureBtn: 'यह सुविधा खोलें',
    helpTopics: [
      {
        id: 'message',
        title: 'मैसेज कैसे भेजें।',
        actionScreen: 'voice',
        steps: [
          'होम स्क्रीन पर बीच में बने बड़े बैंगनी माइक्रोफ़ोन बटन को दबाएँ।',
          'बोलें कि किसे और क्या मैसेज भेजना है। जैसे: "मेरी बेटी को मैसेज भेजो कि मैं शाम को घर आ जाऊंगी।"',
          'SAHAJ पहले आपको पूरा मैसेज दिखाएगा। बिना पूछे कोई मैसेज नहीं भेजा जाता।',
          'भेजने के लिए "हाँ, मैसेज भेजें" दबाएँ, या सुधारने के लिए "मैसेज बदलें" दबाएँ।'
        ]
      },
      {
        id: 'reminder',
        title: 'रिमाइंडर कैसे लगाएँ।',
        actionScreen: 'reminders',
        steps: [
          'माइक्रोफ़ोन दबाएँ और बोलें: "आज रात 8 बजे दवाई लेने की याद दिलाना।"',
          'या नीचे "रिमाइंडर" दबाकर "+ नया रिमाइंडर जोड़ें" चुनें।',
          'आप किसी भी समय रिमाइंडर को पूरा, एडिट या डिलीट कर सकते हैं।'
        ]
      },
      {
        id: 'read-aloud',
        title: 'लिखा हुआ सुनने के लिए क्या करें।',
        actionScreen: 'read-aloud',
        steps: [
          'माइक्रोफ़ोन पर बोलें "कुछ पढ़कर सुनाओ" या नीचे "यह सुविधा खोलें" दबाएँ।',
          'बड़े सफ़ेद बॉक्स में कोई भी टेक्स्ट पेस्ट करें या लिखें।',
          'सुनने के लिए "शुरू करें" दबाएँ। आप कभी भी रोक या बंद कर सकते हैं।'
        ]
      },
      {
        id: 'language',
        title: 'भाषा कैसे बदलें।',
        actionScreen: 'language',
        steps: [
          'होम स्क्रीन के ऊपर दाईं ओर देखें।',
          'हिन्दी, English या Hinglish में से अपनी पसंद चुनें।',
          'SAHAJ तुरंत उसी भाषा में काम करने लगेगा।'
        ]
      },
      {
        id: 'microphone',
        title: 'माइक्रोफ़ोन का उपयोग कैसे करें।',
        actionScreen: 'voice',
        steps: [
          'होम स्क्रीन के बीच में बड़ा बैंगनी गोला दबाएँ।',
          '"मैं सुन रहा हूँ..." दिखने पर आराम से बोलें।',
          'बोलने के बाद "सुनना रोकें" दबाएँ या बाहर आने के लिए "रद्द करें" दबाएँ।'
        ]
      }
    ]
  },

  hinglish: {
    brandName: 'SAHAJ',
    tagline: 'Aapki Aawaz. Aapki Bhasha. Aapki Azaadi.',
    skipToMain: 'Main content par jaayein',
    back: 'Peeche',
    cancel: 'Cancel',
    save: 'Save Karein',
    close: 'Band Karein',
    retry: 'Dobara Try Karein',
    done: 'Ho Gaya',

    welcomeHeading: 'Technology sabke liye aasaan.',
    welcomeSupport: 'Aaram se bolein. Roz ke kaam karein. Independent rahein.',
    getStarted: 'Shuru Karein',

    langHeading: 'Apni Language Chunein',
    langSupport: 'Aap SAHAJ se kis language mein baat karna chahenge?',
    continueBtn: 'Continue',
    langChangedToast: 'Language Hinglish par set ho gayi hai.',

    greetingHello: 'Namaste!',
    greetingPrompt: 'Aaj main aapki kya madad kar sakta hoon?',
    micTapAndSpeak: 'Tap karein aur bolein.',
    micLangHint: 'Hindi, English ya Hinglish.',
    micAriaIdle: 'Bolne ke liye microphone dabaiye',

    navHome: 'Home',
    navReminders: 'Reminders',
    navHelp: 'Help',

    listeningHeading: 'Main sun raha hoon...',
    listeningSupport: 'Apni pasand ki language mein aaram se bolein.',
    listeningStatus: 'Aapki aawaz suni ja rahi hai...',
    processingStatus: 'Aapki baat samjhi ja rahi hai...',
    successStatus: 'Samajh aa gaya!',
    errorStatus: 'Aawaz clear sunai nahi di.',
    transcriptPlaceholder: 'Aap jo bolenge woh yahan dikhega...',
    stopListening: 'Stop Listening',
    typeInsteadToggle: 'Type karna hai ya sample try karein?',
    typeCommandLabel: 'Apni request likhein',
    typeCommandPlaceholder: 'Jaise: Meri beti ko message bhejo ki main shaam ko ghar aa jaungi',
    runCommandBtn: 'Continue',
    samplesTitle: 'Sample command try karein:',
    samplePhrases: [
      'Meri beti ko message bhejo ki main shaam ko ghar aa jaungi.',
      'Aaj raat 8 baje dawai lene ka reminder lagao.',
      'Kuch padh ke sunao.',
      'Abhi kitne baje hain?'
    ],
    speechUnsupportedNotice: 'Is browser mein live voice recognition support nahi hai ya mic permission nahi mili. Aap neeche type karke ya sample chun kar try kar sakte hain.',
    micDeniedNotice: 'Microphone ki permission nahi mili. Browser settings mein mic allow karein, ya neeche type karein.',
    micUnavailableNotice: 'Microphone access nahi ho paaya. Connection aur browser permission check karein, ya neeche type karein.',
    speechNetworkNotice: 'Browser speech service se connection nahi ho paaya. Internet check karein, ya neeche type karein.',
    noSpeechNotice: 'Koi aawaz sunai nahi di. Please "Dobara Try Karein" dabakar thoda paas se bolein.',
    speechStartFailedNotice: 'Voice recognition shuru nahi ho saka. Dobara try karein, ya neeche type karein.',
    unrecognizedResponse: 'Maine aapki baat suni. Aap mujhe message bhejne, reminder set karne, ya text padhkar sunane ke liye bol sakte hain.',
    openReadAloudQuick: 'Read Text Aloud Kholein',
    openRemindersQuick: 'Reminders Dekhein',

    reviewHeading: 'Apna Message Check Karein',
    reviewSupport: 'Bhejne se pehle message zaroor padh lein.',
    simulatedMessageBanner: 'Demo Preview: SAHAJ yeh message sirf demo ke liye dikhata hai. Aapki permission ke bina koi real SMS ya WhatsApp nahi bheja jaata.',
    labelTo: 'To',
    labelYourMessage: 'Aapka Message',
    reviewPrompt: 'SAHAJ ne yeh message tayyar kiya hai. Kya aap bhejna chahte hain?',
    yesSendMessage: 'Yes, Send Message',
    editMessage: 'Edit Message',
    listenMessage: 'Message Sunein',
    messageSentTitle: 'Message Confirm Ho Gaya (Demo)',
    messageSentBody: '{recipient} ke liye aapka message demo mein save ho gaya hai. Real SMS/WhatsApp ke liye external integration zaroori hai.',
    messageSentSpoken: '{recipient} ke liye aapka message demo mein confirm ho gaya hai.',
    backToHome: 'Home Par Jaayein',
    editRecipientLabel: 'Kisko bhejna hai',
    editMessageLabel: 'Message likhein',

    remindersHeading: 'Aapke Reminders',
    remindersSupport: 'Koi bhi zaroori kaam na bhoolein.',
    addReminderBtn: '+ Add Reminder',
    emptyRemindersTitle: 'Abhi koi reminder nahi hai.',
    emptyRemindersSubtitle: 'SAHAJ ko batayein aapko kya yaad rakhna hai.',
    speakReminderBtn: 'Bolkar Reminder Lagao',
    statusUpcoming: 'Upcoming',
    statusOverdue: 'Overdue',
    statusCompleted: 'Completed',
    markComplete: 'Complete Karein',
    markUpcoming: 'Upcoming Karein',
    editBtn: 'Edit',
    deleteBtn: 'Delete',
    undoBtn: 'Undo',
    confirmDeleteReminder: '"{title}" reminder delete karein?',
    reminderDeletedToast: 'Reminder delete ho gaya.',
    reminderAddedToast: 'Reminder save ho gaya.',
    reminderUpdatedToast: 'Reminder update ho gaya.',
    reminderStorageNote: 'Reminders aapke isi device par locally save hote hain. SAHAJ khula rehne par visual aur spoken alerts milte hain; app ya browser poori tarah band hone par browser timer alerts ki guarantee nahi de sakta.',
    modalAddReminder: 'Add Reminder',
    modalEditReminder: 'Edit Reminder',
    reminderTitleLabel: 'Kya yaad rakhna hai?',
    reminderTitlePlaceholder: 'Jaise: Take Medicine / Dawai leni hai',
    reminderDateLabel: 'Date',
    reminderTimeLabel: 'Time',
    todayLabel: 'Today',
    tomorrowLabel: 'Tomorrow',
    voiceCreatedReminderPrefix: 'Reminder save ho gaya:',
    voiceReminderActionView: 'View Reminders',

    clarifyReminderHeading: 'Ek aur detail chahiye...',
    clarifyAskTitle: 'Aapko kis kaam ka reminder set karna hai?',
    clarifyAskDate: '"{title}" ke liye kaunsi date rakhni hai — aaj, kal, ya koi aur date?',
    clarifyAskTime: '{date} ko "{title}" ke liye kitne baje ka time rakhna hai?',
    clarifyAskDateTime: '"{title}" ka reminder kis date aur time par lagana hai?',
    clarifyAskAll: 'Please batayein aapko kya yaad rakhna hai, aur kis date aur time par.',
    clarifyHintChipsTitle: 'Aap yeh bol sakte hain ya tap kar sakte hain:',
    clarifySamplePhrases: [
      'Aaj raat 8 baje',
      'Kal subah 9 baje',
      'Dawai leni hai',
      '15 minute baad'
    ],
    reminderValidationMissingTitle: 'Please likhein ya batayein aapko kya yaad rakhna hai.',
    reminderValidationInvalidDate: 'Please ek valid date chunein.',
    reminderValidationInvalidTime: 'Please ek valid time chunein (jaise 8:00 PM).',
    reminderValidationPastDatetime: 'Yeh date aur time beet chuka hai. Please aane wala date aur time chunein.',
    reminderValidationDuplicate: 'Isi date aur time par yeh reminder pehle se save hai.',
    reminderReviewHeading: 'Apna Reminder Check Karein',
    reminderReviewSupport: 'Save karne se pehle details zaroor check kar lein.',
    reminderReviewNotice: 'SAHAJ ne abhi yeh reminder save nahi kiya hai. Please neeche check karke confirm karein.',
    labelReminderTask: 'Reminder',
    labelReminderDate: 'Date',
    labelReminderTime: 'Time',
    listenReminder: 'Reminder Sunein',
    reminderReviewPrompt: 'Kya aap yeh reminder save karna chahte hain?',
    yesSaveReminder: 'Yes, Save Reminder',
    editReminderBtn: 'Edit Reminder',
    reminderSavedTitle: 'Reminder Save Ho Gaya',
    reminderSavedBody: 'Aapka reminder "{title}" {when} ke liye save kar diya gaya hai.',
    reminderSavedSpoken: '{when} ke liye reminder save ho gaya: {title}.',
    reminderReviewSpoken: '{title} ka reminder, {date} ko {time} par.',
    reminderAlertHeading: 'Reminder Alert',
    reminderAlertSpoken: 'Reminder: {title}. {time} ho gaye hain.',
    dismissAlertBtn: 'Dismiss',

    readAloudHeading: 'Read Text Aloud',
    readAloudSupport: 'SAHAJ aapke liye koi bhi text padhkar sunayega.',
    readAloudPlaceholder: 'Yahan woh text paste ya type karein jo SAHAJ padhkar sunaye...',
    charactersLabel: 'characters',
    clearText: 'Clear Text',
    voiceSelectLabel: 'Voice & Language',
    speedSelectLabel: 'Reading Speed',
    speedSlow: 'Slow (Aaram se)',
    speedNormal: 'Normal',
    playBtn: 'Play',
    pauseBtn: 'Pause',
    resumeBtn: 'Resume',
    stopBtn: 'Stop',
    speakingIndicator: 'Padhkar sunaya ja raha hai...',
    pausedIndicator: 'Paused',
    ttsUnsupportedNotice: 'Is browser mein text-to-speech available nahi hai.',
    ttsErrorNotice: 'Abhi speech play karne mein dikkat aa rahi hai. Please device audio check karein ya doosri voice chunein.',
    sampleReadTextBtn: 'Sample Text Daalein',
    sampleReadText: 'Namaste! SAHAJ mein aapka swagat hai. Main aapke liye messages, dawai ki jankari ya koi bhi text aaram se padhkar suna sakta hoon.',

    helpHeading: 'Main aapki kya madad kar sakta hoon?',
    helpSupport: 'Aasaan steps dekhne ke liye kisi bhi option par tap karein.',
    hearInstructions: 'Instructions Bolkar Sunein',
    stopReading: 'Stop Reading',
    replayWelcome: 'Welcome Screen Phir Dekhein',
    tryFeatureBtn: 'Yeh Feature Kholein',
    helpTopics: [
      {
        id: 'message',
        title: 'Message kaise bhejein.',
        actionScreen: 'voice',
        steps: [
          'Home screen ke beech mein bada purple mic button tap karein.',
          'Bolein kisko aur kya message bhejna hai. Jaise: "Meri beti ko message bhejo ki main shaam ko ghar aa jaungi."',
          'SAHAJ pehle Review screen par message dikhayega. Kuch bhi apne aap send nahi hota.',
          'Confirm karne ke liye "Yes, Send Message" dabaiye, ya badalne ke liye "Edit Message".'
        ]
      },
      {
        id: 'reminder',
        title: 'Reminder kaise set karein.',
        actionScreen: 'reminders',
        steps: [
          'Mic dabakar bolein: "Aaj raat 8 baje dawai lene ka reminder lagao."',
          'Ya neeche "Reminders" par tap karke "+ Add Reminder" chunein.',
          'Aap kabhi bhi reminder ko edit, complete ya delete kar sakte hain.'
        ]
      },
      {
        id: 'read-aloud',
        title: 'Text padhkar kaise sunein.',
        actionScreen: 'read-aloud',
        steps: [
          'Mic dabakar bolein "Read text aloud" ya neeche "Yeh Feature Kholein" dabaiye.',
          'Bade white box mein koi bhi text paste ya type karein.',
          'Sunne ke liye "Play" dabaiye. Kabhi bhi Pause, Resume ya Stop kar sakte hain.'
        ]
      },
      {
        id: 'language',
        title: 'Language kaise change karein.',
        actionScreen: 'language',
        steps: [
          'Home screen ke top-right corner par dekhein.',
          'हिन्दी, English ya Hinglish mein se apni choice tap karein.',
          'SAHAJ turant ussi language mein badal jaayega.'
        ]
      },
      {
        id: 'microphone',
        title: 'Microphone kaise use karein.',
        actionScreen: 'voice',
        steps: [
          'Home screen ke centre mein bada purple mic dabaiye.',
          '"Main sun raha hoon..." dikhne par natural aawaz mein bolein.',
          'Poora hone par "Stop Listening" dabaiye, ya peeche jaane ke liye "Cancel".'
        ]
      }
    ]
  }
};

export function t(lang, key) {
  const dict = translations[lang] || translations.en;
  return dict[key] !== undefined ? dict[key] : translations.en[key];
}

export function getLangMeta(lang) {
  return LANGUAGES.find((l) => l.id === lang) || LANGUAGES[1];
}
