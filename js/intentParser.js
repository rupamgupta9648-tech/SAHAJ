/**
 * Multilingual Voice Command Intent Parser for SAHAJ.
 * Handles English, Hindi (Devanagari), and Hinglish natural utterances.
 */

const RECIPIENT_MAP = {
  'बेटी': { en: 'Daughter', hi: 'बेटी', hinglish: 'Daughter (Beti)' },
  'मेरी बेटी': { en: 'Daughter', hi: 'मेरी बेटी', hinglish: 'Daughter (Beti)' },
  'beti': { en: 'Daughter', hi: 'बेटी', hinglish: 'Daughter (Beti)' },
  'daughter': { en: 'Daughter', hi: 'बेटी', hinglish: 'Daughter' },
  'बेटा': { en: 'Son', hi: 'बेटा', hinglish: 'Son (Beta)' },
  'मेरा बेटा': { en: 'Son', hi: 'मेरा बेटा', hinglish: 'Son (Beta)' },
  'beta': { en: 'Son', hi: 'बेटा', hinglish: 'Son (Beta)' },
  'son': { en: 'Son', hi: 'बेटा', hinglish: 'Son' },
  'माँ': { en: 'Mom', hi: 'माँ', hinglish: 'Mom' },
  'मम्मी': { en: 'Mom', hi: 'मम्मी', hinglish: 'Mummy' },
  'mom': { en: 'Mom', hi: 'माँ', hinglish: 'Mom' },
  'mother': { en: 'Mom', hi: 'माँ', hinglish: 'Mom' },
  'पापा': { en: 'Dad', hi: 'पापा', hinglish: 'Papa' },
  'papa': { en: 'Dad', hi: 'पापा', hinglish: 'Papa' },
  'dad': { en: 'Dad', hi: 'पापा', hinglish: 'Dad' },
  'डॉक्टर': { en: 'Doctor', hi: 'डॉक्टर', hinglish: 'Doctor' },
  'doctor': { en: 'Doctor', hi: 'डॉक्टर', hinglish: 'Doctor' },
  'बहन': { en: 'Sister', hi: 'बहन', hinglish: 'Sister' },
  'sister': { en: 'Sister', hi: 'बहन', hinglish: 'Sister' },
  'भाई': { en: 'Brother', hi: 'भाई', hinglish: 'Brother' },
  'brother': { en: 'Brother', hi: 'भाई', hinglish: 'Brother' }
};

function normalizeRecipient(raw, uiLang = 'en') {
  const cleaned = (raw || '')
    .trim()
    .replace(/^(to|my|मेरे|मेरी|मेरा|meri|mere|mera)\s+/i, (m) => {
      const full = raw.trim().toLowerCase();
      return RECIPIENT_MAP[full] ? m : '';
    })
    .replace(/[.,!?।]+$/g, '')
    .trim();

  const lower = cleaned.toLowerCase();
  const fullLower = (raw || '').trim().toLowerCase();
  if (RECIPIENT_MAP[fullLower]) {
    return RECIPIENT_MAP[fullLower][uiLang] || RECIPIENT_MAP[fullLower].en;
  }
  if (RECIPIENT_MAP[lower]) {
    return RECIPIENT_MAP[lower][uiLang] || RECIPIENT_MAP[lower].en;
  }
  if (!cleaned) {
    return uiLang === 'hi' ? 'परिवार' : 'Family';
  }
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

function getLocalDateISO(offsetDays = 0, now = new Date()) {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offsetDays);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function parseTimeFromText(text) {
  // Check English AM/PM: "8 pm", "8:30 am", "10:15pm"
  const ampmMatch = text.match(/\b(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)\b/i);
  if (ampmMatch) {
    let hour = parseInt(ampmMatch[1], 10);
    const min = ampmMatch[2] ? parseInt(ampmMatch[2], 10) : 0;
    const isPM = ampmMatch[3].toLowerCase().startsWith('p');
    if (isPM && hour < 12) hour += 12;
    if (!isPM && hour === 12) hour = 0;
    return {
      time24: `${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}`,
      matchedFragment: ampmMatch[0]
    };
  }

  // Check Hindi/Hinglish time markers: "शाम 8 बजे", "रात 8:30 बजे", "सुबह 7 baje", "8 baje"
  const hindiMatch = text.match(
    /(?:(सुबह|दोपहर|शाम|रात|subah|dopahar|shaam|sham|raat)\s+)?(\d{1,2})(?::(\d{2}))?\s*(?:बजे|baje)(?:\s+(सुबह|दोपहर|शाम|रात|subah|dopahar|shaam|sham|raat))?/i
  );
  if (hindiMatch) {
    const period = (hindiMatch[1] || hindiMatch[4] || '').toLowerCase();
    let hour = parseInt(hindiMatch[2], 10);
    const min = hindiMatch[3] ? parseInt(hindiMatch[3], 10) : 0;
    const isEveningOrNight = ['शाम', 'रात', 'shaam', 'sham', 'raat'].includes(period);
    const isAfternoon = ['दोपहर', 'dopahar'].includes(period);
    if ((isEveningOrNight || (isAfternoon && hour < 12)) && hour < 12) {
      hour += 12;
    }
    if (['सुबह', 'subah'].includes(period) && hour === 12) {
      hour = 0;
    }
    return {
      time24: `${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}`,
      matchedFragment: hindiMatch[0]
    };
  }

  return null;
}

function parseDateFromText(text, now = new Date()) {
  const lower = text.toLowerCase();
  if (/\b(tomorrow|kal)\b/i.test(lower) || /कल/.test(text)) {
    return { dateISO: getLocalDateISO(1, now), hasWord: true };
  }
  if (/\b(today|aaj)\b/i.test(lower) || /आज/.test(text)) {
    return { dateISO: getLocalDateISO(0, now), hasWord: true };
  }
  return { dateISO: getLocalDateISO(0, now), hasWord: false };
}

function cleanReminderTitle(raw, matchedTimeFragment) {
  let title = raw;
  if (matchedTimeFragment) {
    title = title.replace(matchedTimeFragment, ' ');
  }
  title = title
    .replace(/\b(set a reminder( to| for)?|add( a)? reminder( to| for)?|remind me( to| for)?|reminder( lagao| set karo| jodo)?|yaad dilana|yaad dilaana|today|tomorrow|aaj|kal|at|on|for|ka|ke|ki|lene ka|lene ki)\b/gi, ' ')
    .replace(/(रिमाइंडर\s*(लगाओ|जोड़ो|सेट करो)|याद\s*(दिलाना|दिलाओ)|आज|कल|को|का|की|के लिए|मुझे)/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s,.:;।-]+|[\s,.:;।-]+$/g, '')
    .trim();

  if (!title) return 'Reminder';
  return title.charAt(0).toUpperCase() + title.slice(1);
}

export function parseVoiceCommand(rawText, uiLang = 'en', now = new Date()) {
  const text = (rawText || '').trim();
  if (!text) {
    return { intent: 'empty' };
  }
  const lower = text.toLowerCase();

  // 1. Language change intent
  if (/(switch|change|speak|talk|use|बदलो|बदलें|बात करो|bolo).*(hindi|हिन्दी|english|अंग्रेजी|hinglish)/i.test(text) ||
      /^(hindi|हिन्दी|english|hinglish)(\s+please)?$/i.test(text)) {
    let targetLang = null;
    if (/hinglish/i.test(lower)) targetLang = 'hinglish';
    else if (/hindi|हिन्दी/.test(lower)) targetLang = 'hi';
    else if (/english|अंग्रेजी/.test(lower)) targetLang = 'en';

    if (targetLang) {
      return { intent: 'change_language', targetLang };
    }
  }

  // 2. Help intent
  if (/^(help|madad|मदद)/i.test(lower) || /(need help|how to use|मदद चाहिए|मदद करो|samjhao)/i.test(lower)) {
    return { intent: 'open_help' };
  }

  // 3. View reminders intent
  if (/(show|view|open|list|देखना|दिखाओ|dikhao).*(reminder|रिमाइंडर)/i.test(text)) {
    return { intent: 'open_reminders' };
  }

  // 4. Read text aloud intent
  if (/(read.*aloud|read this|read text|पढ़कर सुनाओ|पढ़ कर सुनाओ|पढ़ो|padh ke sunao|padhkar sunao)/i.test(text)) {
    const quotedMatch = text.match(/(?:read this|read aloud|पढ़ो|पढ़कर सुनाओ|padh ke sunao)[:\s-]+(.+)$/i);
    const extractedText = quotedMatch && quotedMatch[1] ? quotedMatch[1].trim() : '';
    return {
      intent: 'read_aloud',
      text: extractedText
    };
  }

  // 5. Messaging intent (Hindi, Hinglish, English)
  // Pattern A (Hindi): "मेरी बेटी को मैसेज भेजो कि मैं शाम को घर आ जाऊंगी।"
  const hiMsgMatch = text.match(
    /^(.+?)\s+को\s+(?:मैसेज|संदेश|whatsapp)\s*(?:भेजो|भेज दो|करो|कर दो|लिखो)?\s*(?:कि|की)?\s*(.+)$/i
  );
  if (hiMsgMatch) {
    return {
      intent: 'prepare_message',
      recipient: normalizeRecipient(hiMsgMatch[1], uiLang),
      message: hiMsgMatch[2].trim()
    };
  }

  // Pattern B (Hinglish): "Meri beti ko message bhejo ki main shaam ko ghar aa jaungi"
  const hinglishMsgMatch = text.match(
    /^(.+?)\s+ko\s+(?:message|msg|sandesh|whatsapp)\s*(?:bhejo|bhej do|karo|kar do|likho)?\s*(?:ki|that)?\s*(.+)$/i
  );
  if (hinglishMsgMatch) {
    return {
      intent: 'prepare_message',
      recipient: normalizeRecipient(hinglishMsgMatch[1], uiLang),
      message: hinglishMsgMatch[2].trim()
    };
  }

  // Pattern C (English): "Send a message to my daughter that I will be home in the evening"
  const enMsgMatch = text.match(
    /^(?:please\s+)?(?:send\s+(?:a\s+)?)?(?:message|text|sms|whatsapp)\s+(?:to\s+)?(.+?)(?:\s+that\s+|\s+saying\s+|\s*[:,-]\s*|\s+to\s+)(.+)$/i
  );
  if (enMsgMatch) {
    return {
      intent: 'prepare_message',
      recipient: normalizeRecipient(enMsgMatch[1], uiLang),
      message: enMsgMatch[2].trim()
    };
  }

  // Pattern D (Shorter English): "Message Daughter I reached safely"
  const enShortMsg = text.match(/^(?:send\s+(?:a\s+)?message\s+to|message|text)\s+([a-zA-Z\u0900-\u097F]+)\s+(.+)$/i);
  if (enShortMsg) {
    return {
      intent: 'prepare_message',
      recipient: normalizeRecipient(enShortMsg[1], uiLang),
      message: enShortMsg[2].trim()
    };
  }

  // 6. Reminder creation intent
  if (/(remind|reminder|रिमाइंडर|याद दिला|yaad dila)/i.test(text)) {
    const parsedTime = parseTimeFromText(text);
    const parsedDate = parseDateFromText(text, now);
    const title = cleanReminderTitle(text, parsedTime?.matchedFragment || '');
    return {
      intent: 'create_reminder',
      title,
      date: parsedDate.dateISO,
      time: parsedTime ? parsedTime.time24 : '09:00'
    };
  }

  // 7. Time query
  if (/(what time|current time|time is it|कितने बजे|क्या समय|kitne baje|time kya)/i.test(text)) {
    const formattedTime = now.toLocaleTimeString(uiLang === 'hi' ? 'hi-IN' : 'en-IN', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true
    });
    const reply =
      uiLang === 'hi'
        ? `अभी ${formattedTime} हुए हैं।`
        : uiLang === 'hinglish'
          ? `Abhi ${formattedTime} baje hain.`
          : `The current time is ${formattedTime}.`;
    return { intent: 'answer', reply };
  }

  // 8. Greeting
  if (/^(namaste|hello|hi|hey|नमस्ते|प्रणाम)/i.test(text)) {
    const reply =
      uiLang === 'hi'
        ? 'नमस्ते! बताइए, आज मैं आपकी क्या मदद कर सकता हूँ?'
        : uiLang === 'hinglish'
          ? 'Namaste! Bataiye, aaj main aapki kya madad kar sakta hoon?'
          : 'Namaste! How can I help you today?';
    return { intent: 'answer', reply };
  }

  return { intent: 'unknown', rawText: text };
}
