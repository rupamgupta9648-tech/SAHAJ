const COPY = {
  en: {
    clarificationTarget: 'Which reminder do you mean? Please tell me its task.',
    clarificationDelete: ({ title }) => `Do you want me to delete the ${title} reminder? Say yes to confirm or no to cancel.`,
    clarificationNextWeek: 'Which day next week should I check?',
    clarificationChange: 'What would you like to change: the task, date, or time?',
    clarificationCreate: 'What should I remind you about, and when?',
    cancelled: 'Okay, cancelled.',
    createFailed: 'I could not confirm that the reminder was saved. Please try again.',
    updateFailed: 'I could not confirm that change. Please try again.',
    deleteFailed: 'I could not confirm that the reminder was deleted. Please try again.',
    noResults: 'I could not find any matching reminders.',
    unsupported: 'Sorry, I did not understand that. You can ask me to create or change a reminder.',
    general: 'I’m here to help. What would you like to do?',
    created: ({ title, when }) => `Reminder set: ${title}${when ? `, ${when}` : ''}.`,
    updated: ({ title, change }) => `Updated ${title}${change ? `: ${change}` : ''}.`,
    deleted: ({ title }) => `Deleted the ${title} reminder.`,
    list: ({ label, items }) => `${label}${items.join('. ')}.`
  },
  hinglish: {
    clarificationTarget: 'Kaunsa reminder? Kripya uska task bataiye.',
    clarificationDelete: ({ title }) => `${title} reminder delete kar doon? Confirm karne ke liye yes, cancel karne ke liye no kahein.`,
    clarificationNextWeek: 'Next week ke kis din ke reminders check karoon?',
    clarificationChange: 'Kya badalna hai: task, date, ya time?',
    clarificationCreate: 'Kis kaam ke liye aur kab yaad dilaoon?',
    cancelled: 'Theek hai, cancel kar diya.',
    createFailed: 'Reminder save hua hai, yeh confirm nahi ho saka. Kripya phir koshish karein.',
    updateFailed: 'Change confirm nahi ho saka. Kripya phir koshish karein.',
    deleteFailed: 'Reminder delete hona confirm nahi hua. Kripya phir koshish karein.',
    noResults: 'Mujhe usse milte-julte reminders nahi mile.',
    unsupported: 'Maaf kijiye, main samajh nahi paaya. Aap reminder banane ya badalne ko keh sakte hain.',
    general: 'Main madad ke liye yahan hoon. Aap kya karna chahenge?',
    created: ({ title, when }) => `Reminder set ho gaya: ${title}${when ? `, ${when}` : ''}.`,
    updated: ({ title, change }) => `${title} reminder${change ? `: ${change}` : ''} update ho gaya.`,
    deleted: ({ title }) => `${title} reminder delete ho gaya.`,
    list: ({ label, items }) => `${label}${items.join('. ')}.`
  },
  hi: {
    clarificationTarget: 'आप किस रिमाइंडर की बात कर रहे हैं? कृपया उसका काम बताएं।',
    clarificationDelete: ({ title }) => `क्या ${title} का रिमाइंडर हटाऊँ? पुष्टि के लिए हाँ या रद्द करने के लिए नहीं कहें।`,
    clarificationNextWeek: 'अगले हफ़्ते के किस दिन के रिमाइंडर देखूँ?',
    clarificationChange: 'आप क्या बदलना चाहते हैं: काम, तारीख़ या समय?',
    clarificationCreate: 'किस काम के लिए और कब याद दिलाऊँ?',
    cancelled: 'ठीक है, रद्द कर दिया।',
    createFailed: 'रिमाइंडर सेव हुआ है, इसकी पुष्टि नहीं हो सकी। कृपया फिर कोशिश करें।',
    updateFailed: 'बदलाव की पुष्टि नहीं हो सकी। कृपया फिर कोशिश करें।',
    deleteFailed: 'रिमाइंडर हटने की पुष्टि नहीं हो सकी। कृपया फिर कोशिश करें।',
    noResults: 'मुझे इससे मेल खाते रिमाइंडर नहीं मिले।',
    unsupported: 'माफ़ कीजिए, मैं समझ नहीं पाया। आप रिमाइंडर बनाने या बदलने के लिए कह सकते हैं।',
    general: 'मैं मदद के लिए यहाँ हूँ। आप क्या करना चाहेंगे?',
    created: ({ title, when }) => `रिमाइंडर सेट हो गया: ${title}${when ? `, ${when}` : ''}।`,
    updated: ({ title, change }) => `${title} का रिमाइंडर${change ? `: ${change}` : ''} बदल दिया।`,
    deleted: ({ title }) => `${title} का रिमाइंडर हटा दिया।`,
    list: ({ label, items }) => `${label}${items.join('। ')}।`
  }
};

function getCopy(language) {
  return COPY[language] || COPY.en;
}

function containsUnverifiedSuccess(reply) {
  return /\b(created|saved|set|updated|changed|deleted|cancelled|removed|done|complete[dt]?)\b|(?:ho|kar|ban)\s+gaya|kar\s+diya|रिमाइंडर.{0,20}(सेव|बना|बदल|हट)|रिमाइंडर.{0,20}(गया|दिया)|reminder.{0,20}(save|set|update|delete)/i.test(reply);
}

export function composeContextualResponse({
  type,
  language = 'en',
  title = '',
  when = '',
  change = '',
  items = [],
  dateLabel = '',
  missingFields = [],
  modelReply = '',
  errorMessage = ''
} = {}) {
  const copy = getCopy(language);
  const safeTitle = String(title || '').trim();
  const safeWhen = String(when || '').trim();

  switch (type) {
    case 'create-confirmed':
      return copy.created({ title: safeTitle || (language === 'hi' ? 'रिमाइंडर' : 'reminder'), when: safeWhen });
    case 'update-confirmed':
      return copy.updated({
        title: safeTitle || (language === 'hi' ? 'रिमाइंडर' : 'reminder'),
        change: String(change || safeWhen).trim()
      });
    case 'delete-confirmed':
      return copy.deleted({ title: safeTitle || (language === 'hi' ? 'रिमाइंडर' : 'reminder') });
    case 'clarify-target':
      return copy.clarificationTarget;
    case 'confirm-delete':
      return copy.clarificationDelete({ title: safeTitle || (language === 'hi' ? 'रिमाइंडर' : 'reminder') });
    case 'clarify-next-week':
      return copy.clarificationNextWeek;
    case 'clarify-change':
      return copy.clarificationChange;
    case 'clarify-create':
      if (missingFields.includes('title') && !missingFields.includes('date') && !missingFields.includes('time')) {
        return language === 'hi' ? 'किस काम के लिए याद दिलाऊँ?' : language === 'hinglish' ? 'Kis kaam ke liye yaad dilaoon?' : 'What should I remind you about?';
      }
      if (missingFields.includes('date') || missingFields.includes('time')) {
        return language === 'hi' ? 'किस तारीख़ और समय पर याद दिलाऊँ?' : language === 'hinglish' ? 'Kis date aur time par yaad dilaoon?' : 'What date and time should I use?';
      }
      return copy.clarificationCreate;
    case 'cancel-confirmed':
      return copy.cancelled;
    case 'create-failed':
      return copy.createFailed;
    case 'update-failed':
      return copy.updateFailed;
    case 'delete-failed':
      return copy.deleteFailed;
    case 'no-results':
      return copy.noResults;
    case 'validation-error':
      return String(errorMessage || copy.general);
    case 'list':
      if (!items.length) return copy.noResults;
      return copy.list({
        label: dateLabel ? `${dateLabel}: ` : '',
        items: items.map((item) => `${item.title}${item.when ? `, ${item.when}` : ''}`)
      });
    case 'general': {
      const candidate = String(modelReply || '').trim();
      if (!candidate || candidate.length > 240 || containsUnverifiedSuccess(candidate)) return copy.general;
      return candidate;
    }
    case 'unsupported':
    default:
      return copy.unsupported;
  }
}

export function composeOperationResponse({ operation, confirmed, language = 'en', ...details } = {}) {
  const operationTypes = {
    create: ['create-confirmed', 'create-failed'],
    update: ['update-confirmed', 'update-failed'],
    delete: ['delete-confirmed', 'delete-failed']
  };
  const types = operationTypes[operation];
  if (!types) return composeContextualResponse({ type: 'unsupported', language });
  return composeContextualResponse({
    type: types[confirmed ? 0 : 1],
    language,
    ...details
  });
}

export function personalizeResponse(message, { language = 'en', responseStyle = 'concise' } = {}) {
  const response = String(message || '').trim();
  if (responseStyle !== 'friendly' || !response) return response;
  const isConfirmedOperation = /\b(reminder set|updated\b|deleted the\b)\b|रिमाइंडर (सेट|हटा|बदल)|का रिमाइंडर.{0,12}बदल|reminder delete ho gaya|update ho gaya/i.test(response);
  if (!isConfirmedOperation) return response;
  const followUp = language === 'hi'
    ? 'और किसी चीज़ में मदद चाहिए तो बताइए।'
    : language === 'hinglish'
      ? 'Aur kisi cheez mein help chahiye toh bataiye.'
      : 'Let me know if you need anything else.';
  return `${response} ${followUp}`;
}

export function presentAssistantResponse(message, { language = 'en', onDisplay, speak } = {}) {
  const response = String(message || '').trim();
  if (!response) return '';
  onDisplay?.(response);
  speak?.(response, { lang: language });
  return response;
}
