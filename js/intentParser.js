/**
 * Multilingual Voice Command Intent Parser for SAHAJ.
 * Handles English, Hindi (Devanagari), and Hinglish natural utterances.
 */

import { requestAIIntent } from './aiClient.js';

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

const NUMBER_WORDS = {
  'one': 1, 'two': 2, 'three': 3, 'four': 4, 'five': 5, 'six': 6,
  'seven': 7, 'eight': 8, 'nine': 9, 'ten': 10, 'eleven': 11, 'twelve': 12,
  'ek': 1, 'do': 2, 'teen': 3, 'char': 4, 'chaar': 4, 'paanch': 5, 'panch': 5,
  'chhe': 6, 'che': 6, 'saat': 7, 'sat': 7, 'aath': 8, 'ath': 8,
  'nau': 9, 'das': 10, 'gyarah': 11, 'barah': 12,
  'एक': 1, 'दो': 2, 'तीन': 3, 'चार': 4, 'पाँच': 5, 'पांच': 5,
  'छह': 6, 'सात': 7, 'आठ': 8, 'नौ': 9, 'दस': 10, 'ग्यारह': 11, 'बारह': 12
};

const WEEKDAYS = {
  sunday: 0, sun: 0, ravivar: 0, रविवार: 0,
  monday: 1, mon: 1, somvar: 1, somwar: 1, सोमवार: 1,
  tuesday: 2, tue: 2, mangalvar: 2, मंगलवार: 2,
  wednesday: 3, wed: 3, budhvar: 3, बुधवार: 3,
  thursday: 4, thu: 4, guruvar: 4, गुरुवार: 4,
  friday: 5, fri: 5, shukravar: 5, शुक्रवार: 5,
  saturday: 6, sat: 6, shanivar: 6, शनिवार: 6
};

const MONTHS = {
  jan: 0, january: 0, feb: 1, february: 1, mar: 2, march: 2,
  apr: 3, april: 3, may: 4, jun: 5, june: 5, jul: 6, july: 6,
  aug: 7, august: 7, sep: 8, sept: 8, september: 8,
  oct: 9, october: 9, nov: 10, november: 10, dec: 11, december: 11
};

export function detectCommandLanguage(text, fallbackLang = 'en') {
  const s = String(text || '').trim();
  if (!s) return fallbackLang;
  if (/[\u0900-\u097F]/.test(s)) return 'hi';
  if (/\b(kal|aaj|parso|baje|subah|shaam|sham|raat|dopahar|yaad|dilana|dilaana|lagao|karna|mujhe|mummy|papa|beti|beta|dawai|ke liye|bhejo|sunao|padh|kitne|abhi)\b/i.test(s)) {
    return 'hinglish';
  }
  if (fallbackLang === 'hi') return 'en';
  return fallbackLang === 'hinglish' ? 'en' : fallbackLang;
}

function parseTimeFromText(text, now = new Date()) {
  const fragments = [];

  // 1. Relative time: "in 15 minutes", "in 2 hours", "10 minute baad", "15 मिनट बाद"
  const relEn = text.match(/\bin\s+(\d{1,3})\s*(minute|minutes|min|mins|hour|hours|hr|hrs)\b/i);
  const relHi = text.match(/\b(\d{1,3})\s*(minute|minutes|min|mins|घंटे|घंटा|मिनट)\s*(?:baad|बाद)\b/i);
  const relMatch = relEn || relHi;
  if (relMatch) {
    const qty = parseInt(relMatch[1], 10);
    const unit = relMatch[2].toLowerCase();
    const isHour = unit.startsWith('h') || unit.startsWith('घ');
    const target = new Date(now.getTime() + qty * (isHour ? 60 : 1) * 60 * 1000);
    return {
      time24: `${String(target.getHours()).padStart(2, '0')}:${String(target.getMinutes()).padStart(2, '0')}`,
      relativeDateISO: getLocalDateISO(0, target),
      matchedFragment: relMatch[0],
      isValid: true
    };
  }

  // 2. English AM/PM: "8 pm", "8:30 am", "10:15pm"
  const ampmMatch = text.match(/\b(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)\b/i);
  if (ampmMatch) {
    let hour = parseInt(ampmMatch[1], 10);
    const min = ampmMatch[2] ? parseInt(ampmMatch[2], 10) : 0;
    if (hour < 1 || hour > 12 || min < 0 || min > 59) {
      return { isValid: false, invalidReason: 'invalid_time', matchedFragment: ampmMatch[0] };
    }
    const isPM = ampmMatch[3].toLowerCase().startsWith('p');
    if (isPM && hour < 12) hour += 12;
    if (!isPM && hour === 12) hour = 0;
    return {
      time24: `${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}`,
      matchedFragment: ampmMatch[0],
      isValid: true
    };
  }

  const naturalPeriodMatch = text.match(
    /\b(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(?:in\s+the\s+)?(morning|afternoon|evening|tonight|night)\b/i
  );
  if (naturalPeriodMatch) {
    let hour = Number(naturalPeriodMatch[1]);
    const minute = Number(naturalPeriodMatch[2] || 0);
    const period = naturalPeriodMatch[3].toLowerCase();
    if (hour < 1 || hour > 12 || minute > 59) {
      return { isValid: false, invalidReason: 'invalid_time', matchedFragment: naturalPeriodMatch[0] };
    }
    if (['afternoon', 'evening', 'tonight', 'night'].includes(period) && hour < 12) hour += 12;
    if (period === 'morning' && hour === 12) hour = 0;
    return {
      time24: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
      matchedFragment: naturalPeriodMatch[0],
      hasExplicitPeriod: true,
      isValid: true
    };
  }

  // 3. Spoken word + AM/PM: "eight pm", "seven thirty"? -> handle "eight pm" / "ten am"
  const wordAmPm = text.match(/\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s+(a\.?m\.?|p\.?m\.?)\b/i);
  if (wordAmPm) {
    let hour = NUMBER_WORDS[wordAmPm[1].toLowerCase()];
    const isPM = wordAmPm[2].toLowerCase().startsWith('p');
    if (isPM && hour < 12) hour += 12;
    if (!isPM && hour === 12) hour = 0;
    return {
      time24: `${String(hour).padStart(2, '0')}:00`,
      matchedFragment: wordAmPm[0],
      isValid: true
    };
  }

  // 4. Hindi/Hinglish time markers with digits: "शाम 8 बजे", "रात 8:30 बजे", "सुबह 7 baje", "8 baje"
  const hindiMatch = text.match(
    /(?:(सुबह|दोपहर|शाम|रात|subah|dopahar|shaam|sham|raat)\s+)?(\d{1,2})(?::(\d{2}))?\s*(?:बजे|baje)(?:\s+(सुबह|दोपहर|शाम|रात|subah|dopahar|shaam|sham|raat))?/i
  );
  if (hindiMatch) {
    const period = (hindiMatch[1] || hindiMatch[4] || '').toLowerCase();
    let hour = parseInt(hindiMatch[2], 10);
    const min = hindiMatch[3] ? parseInt(hindiMatch[3], 10) : 0;
    if (hour < 0 || hour > 23 || min < 0 || min > 59) {
      return { isValid: false, invalidReason: 'invalid_time', matchedFragment: hindiMatch[0] };
    }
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
      matchedFragment: hindiMatch[0],
      hasExplicitPeriod: Boolean(period),
      isValid: true
    };
  }

  // 5. Hindi/Hinglish spoken number words + baje: "subah saat baje", "आठ बजे"
  const wordKeys = Object.keys(NUMBER_WORDS).join('|');
  const hindiWordRegex = new RegExp(
    `(?:(सुबह|दोपहर|शाम|रात|subah|dopahar|shaam|sham|raat)\\s+)?(${wordKeys})\\s*(?:बजे|baje)(?:\\s+(सुबह|दोपहर|शाम|रात|subah|dopahar|shaam|sham|raat))?`,
    'i'
  );
  const hindiWordMatch = text.match(hindiWordRegex);
  if (hindiWordMatch) {
    const period = (hindiWordMatch[1] || hindiWordMatch[3] || '').toLowerCase();
    let hour = NUMBER_WORDS[hindiWordMatch[2].toLowerCase()];
    if (hour !== undefined) {
      const isEveningOrNight = ['शाम', 'रात', 'shaam', 'sham', 'raat'].includes(period);
      const isAfternoon = ['दोपहर', 'dopahar'].includes(period);
      if ((isEveningOrNight || (isAfternoon && hour < 12)) && hour < 12) {
        hour += 12;
      }
      if (['सुबह', 'subah'].includes(period) && hour === 12) {
        hour = 0;
      }
      return {
        time24: `${String(hour).padStart(2, '0')}:00`,
        matchedFragment: hindiWordMatch[0],
        hasExplicitPeriod: Boolean(period),
        isValid: true
      };
    }
  }

  // 6. Explicit 24h HH:MM (e.g. "20:00", "07:30")
  const time24Match = text.match(/\b(\d{1,2}):(\d{2})\b/);
  if (time24Match) {
    const hour = parseInt(time24Match[1], 10);
    const min = parseInt(time24Match[2], 10);
    if (hour < 0 || hour > 23 || min < 0 || min > 59) {
      return { isValid: false, invalidReason: 'invalid_time', matchedFragment: time24Match[0] };
    }
    return {
      time24: `${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}`,
      matchedFragment: time24Match[0],
      hasExplicitPeriod: false,
      isValid: true
    };
  }

  // 7. Noon / Midnight
  if (/\bnoon\b/i.test(text)) {
    return { time24: '12:00', matchedFragment: text.match(/\bnoon\b/i)[0], isValid: true };
  }
  if (/\bmidnight\b/i.test(text)) {
    return { time24: '00:00', matchedFragment: text.match(/\bmidnight\b/i)[0], isValid: true };
  }

  // 8. Detect period hints without exact clock time ("shaam ko", "morning", "tonight")
  const periodMatch = text.match(/(?:(सुबह|दोपहर|शाम|रात|subah|dopahar|shaam|sham|raat)(?:\s+(?:को|ko|mein))?|\b(morning|afternoon|evening|tonight|night)\b)/i);
  if (periodMatch) {
    fragments.push(periodMatch[0]);
    const p = periodMatch[0].toLowerCase();
    let periodHint = 'morning';
    if (/(shaam|sham|evening|शाम)/.test(p)) periodHint = 'evening';
    else if (/(raat|night|tonight|रात)/.test(p)) periodHint = 'night';
    else if (/(dopahar|afternoon|दोपहर)/.test(p)) periodHint = 'afternoon';
    return {
      time24: null,
      periodHint,
      matchedFragment: periodMatch[0],
      isValid: true
    };
  }

  return null;
}

function parseDateFromText(text, now = new Date()) {
  // ISO YYYY-MM-DD
  const isoMatch = text.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    const dt = new Date(y, m - 1, d);
    if (dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d) {
      return { dateISO: isoMatch[0], hasWord: true, matchedFragment: isoMatch[0], isValid: true };
    }
    return { dateISO: null, hasWord: true, matchedFragment: isoMatch[0], isValid: false };
  }

  // Day after tomorrow / parso / परसों
  const parsoMatch = text.match(/\b(day after tomorrow|parso|parson)\b/i) || text.match(/परसों/);
  if (parsoMatch) {
    return { dateISO: getLocalDateISO(2, now), hasWord: true, matchedFragment: parsoMatch[0], isValid: true };
  }

  // Tomorrow / kal / कल
  const tmrMatch = text.match(/\b(tomorrow|kal)\b/i) || text.match(/कल/);
  if (tmrMatch) {
    return { dateISO: getLocalDateISO(1, now), hasWord: true, matchedFragment: tmrMatch[0], isValid: true };
  }

  // Today / aaj / आज / tonight
  const todayMatch = text.match(/\b(today|tonight|aaj)\b/i) || text.match(/आज/);
  if (todayMatch) {
    return { dateISO: getLocalDateISO(0, now), hasWord: true, matchedFragment: todayMatch[0], isValid: true };
  }

  const nextWeekMatch = text.match(/\bnext\s+week\b/i);
  if (nextWeekMatch) {
    return {
      dateISO: null,
      hasWord: true,
      matchedFragment: nextWeekMatch[0],
      needsClarification: true,
      isValid: true
    };
  }

  // Month + Day or Day + Month: "5 Dec", "Dec 5", "30 November"
  const monthNames = Object.keys(MONTHS).join('|');
  const dmMatch = text.match(new RegExp(`\\b(\\d{1,2})\\s+(${monthNames})\\b`, 'i'));
  const mdMatch = text.match(new RegExp(`\\b(${monthNames})\\s+(\\d{1,2})\\b`, 'i'));
  if (dmMatch || mdMatch) {
    const day = Number(dmMatch ? dmMatch[1] : mdMatch[2]);
    const monthIdx = MONTHS[(dmMatch ? dmMatch[2] : mdMatch[1]).toLowerCase()];
    const year = now.getFullYear();
    const dt = new Date(year, monthIdx, day);
    if (dt.getMonth() === monthIdx && dt.getDate() === day) {
      const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      if (dt < todayStart) dt.setFullYear(year + 1);
      return {
        dateISO: getLocalDateISO(0, dt),
        hasWord: true,
        matchedFragment: (dmMatch || mdMatch)[0],
        isValid: true
      };
    }
    return { dateISO: null, hasWord: true, matchedFragment: (dmMatch || mdMatch)[0], isValid: false };
  }

  // Weekday names: "Monday", "Somwar", "सोमवार"
  const weekdayKeys = Object.keys(WEEKDAYS).join('|');
  const weekdayMatch = text.match(new RegExp(`(?:on\\s+)?\\b(${weekdayKeys})\\b`, 'i')) ||
    text.match(/(रविवार|सोमवार|मंगलवार|बुधवार|गुरुवार|शुक्रवार|शनिवार)/);
  if (weekdayMatch) {
    const key = (weekdayMatch[1] || weekdayMatch[0]).toLowerCase();
    const targetDay = WEEKDAYS[key];
    if (targetDay !== undefined) {
      let diff = (targetDay - now.getDay() + 7) % 7;
      if (diff === 0) diff = 7;
      if (new RegExp(`\\bnext\\s+(?:week\\s+)?(?:${weekdayKeys})`, 'i').test(text)) {
        const daysUntilNextWeek = 7 - now.getDay();
        diff = daysUntilNextWeek + targetDay;
        if (diff <= 0) diff += 7;
      }
      return { dateISO: getLocalDateISO(diff, now), hasWord: true, matchedFragment: weekdayMatch[0], isValid: true };
    }
  }

  return { dateISO: null, hasWord: false, matchedFragment: '', isValid: true };
}

function cleanReminderTitle(raw, fragmentsToRemove = []) {
  let title = String(raw || '');
  for (const frag of fragmentsToRemove) {
    if (frag) {
      title = title.replace(frag, ' ');
    }
  }
  title = title
    .replace(/\b(please\s+)?(set\s+(a\s+)?reminder(\s+(to|for))?|add(\s+a)?\s+reminder(\s+(to|for))?|remind\s+me(\s+(to|for))?|create\s+(a\s+)?reminder(\s+(to|for))?)\b/gi, ' ')
    .replace(/\b(reminder\s*(lagao|set\s*karo|jodo|bana\s*do)?|yaad\s*(dilana|dilaana|dilao|karana|karaana|rakhna)|mujhe|mere\s*ko)\b/gi, ' ')
    .replace(/\b(today|tomorrow|tonight|aaj|kal|parso|parson|ke\s+liye|lene\s+ka|lene\s+ki)\b/gi, ' ')
    .replace(/(रिमाइंडर\s*(लगाओ|जोड़ो|सेट करो)|याद\s*(दिलाना|दिलाओ)|आज|कल|परसों|के लिए|मुझे)/g, ' ')
    .replace(/\b(subah|dopahar|shaam|sham|raat)\s*(ko|mein)?\b/gi, ' ')
    .replace(/(सुबह|दोपहर|शाम|रात)\s*(को|में)?/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s,.:;।-]+|[\s,.:;।-]+$/g, '')
    .replace(/\s+(at|on|for)\s+(?=(at|on|for|$))/gi, ' ')
    .replace(/^\s*(to|for|at|on|about|ki|ka|ke|को|का|की)\s+/i, ' ')
    .replace(/(?:\s+(?:to|for|at|on|ka|ke|ki|को|का|की))+\s*$/i, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s,.:;।-]+|[\s,.:;।-]+$/g, '')
    .trim();

  if (!title) return '';
  return title.charAt(0).toUpperCase() + title.slice(1);
}

function applyPeriodHintToTime(time24, periodHint) {
  if (!time24 || !periodHint) return time24;
  const [hStr, mStr] = time24.split(':');
  let hour = parseInt(hStr, 10);
  if (Number.isNaN(hour)) return time24;
  if ((periodHint === 'evening' || periodHint === 'night') && hour >= 1 && hour < 12) {
    hour += 12;
  } else if (periodHint === 'afternoon' && hour >= 1 && hour <= 6) {
    hour += 12;
  }
  return `${String(hour).padStart(2, '0')}:${mStr}`;
}

export function parseReminderClarification(replyText, existingDraft, uiLang = 'en', now = new Date()) {
  const text = String(replyText || '').trim();
  const base = {
    title: existingDraft?.title || '',
    date: existingDraft?.date || null,
    time: existingDraft?.time || null,
    periodHint: existingDraft?.periodHint || null,
    language: existingDraft?.language || detectCommandLanguage(text, uiLang)
  };

  if (!text) {
    const missingFields = getMissingReminderFields(base);
    return {
      ...base,
      missingFields,
      needsClarification: missingFields.length > 0,
      invalidTime: false,
      invalidDate: false
    };
  }

  let parsedTime = parseTimeFromText(text, now);
  const parsedDate = parseDateFromText(text, now);

  let nextDate = base.date;
  let nextTime = base.time;
  let nextPeriod = base.periodHint;
  let invalidTime = false;
  let invalidDate = false;

  if (parsedDate.hasWord) {
    if (parsedDate.isValid === false) {
      invalidDate = true;
    } else if (parsedDate.dateISO) {
      nextDate = parsedDate.dateISO;
    }
  }

  // In clarification mode, accept a bare hour (e.g. "8" or "at 8") when time is still missing.
  if (!parsedTime && !nextTime && base.title) {
    const remainder = (parsedDate.matchedFragment ? text.replace(parsedDate.matchedFragment, ' ') : text).trim();
    const bareHour = remainder.match(/^(?:at\s+)?(\d{1,2})(?:\s*(?:ko|par|on))?$/i);
    if (bareHour) {
      const hour = parseInt(bareHour[1], 10);
      if (hour >= 0 && hour <= 23) {
        parsedTime = {
          time24: `${String(hour).padStart(2, '0')}:00`,
          matchedFragment: bareHour[0],
          hasExplicitPeriod: false,
          isValid: true
        };
      } else {
        parsedTime = { isValid: false, invalidReason: 'invalid_time', matchedFragment: bareHour[0] };
      }
    }
  }

  if (parsedTime) {
    if (parsedTime.isValid === false) {
      invalidTime = true;
    } else {
      if (parsedTime.periodHint) nextPeriod = parsedTime.periodHint;
      if (parsedTime.time24) {
        nextTime =
          parsedTime.hasExplicitPeriod === false && nextPeriod
            ? applyPeriodHintToTime(parsedTime.time24, nextPeriod)
            : parsedTime.time24;
      }
      if (parsedTime.relativeDateISO && !nextDate) nextDate = parsedTime.relativeDateISO;
    }
  }

  let nextTitle = base.title;
  if (!nextTitle) {
    const cleaned = cleanReminderTitle(text, [
      parsedTime?.matchedFragment || '',
      parsedDate?.matchedFragment || ''
    ]);
    if (cleaned) nextTitle = cleaned;
  }

  const merged = {
    title: nextTitle,
    date: nextDate,
    time: nextTime,
    periodHint: nextPeriod,
    language: base.language
  };

  const missingFields = getMissingReminderFields(merged);
  return {
    ...merged,
    missingFields,
    needsClarification: missingFields.length > 0 || invalidTime || invalidDate,
    invalidTime,
    invalidDate
  };
}

function getMissingReminderFields({ title, date, time }) {
  const missing = [];
  if (!String(title || '').trim()) missing.push('title');
  if (!date) missing.push('date');
  if (!time) missing.push('time');
  return missing;
}

export function parseVoiceCommand(rawText, uiLang = 'en', now = new Date()) {
  const text = (rawText || '').trim();
  if (!text) {
    return { intent: 'empty' };
  }
  const lower = text.toLowerCase();

  if (/^(cancel|never\s*mind|nevermind|stop|रद्द|छोड़ो|छोडो|band\s*karo|rehne\s*do)\b/i.test(text) &&
      !/\b(reminder|रिमाइंडर)\b/i.test(text)) {
    return { intent: 'cancel_operation' };
  }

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
  if (/^(change|update|edit|set|reschedule|move|badlo|badal|बदल).*(reminder|yaad|याद)|^change\s+that\s+reminder\b/i.test(text)) {
    const parsedTime = parseTimeFromText(text, now);
    const parsedDate = parseDateFromText(text, now);
    return {
      intent: 'update_reminder',
      title: cleanReminderTitle(text, [parsedTime?.matchedFragment || '', parsedDate?.matchedFragment || '']),
      date: parsedDate.hasWord && parsedDate.isValid !== false ? parsedDate.dateISO : null,
      time: parsedTime && parsedTime.isValid !== false ? parsedTime.time24 : null,
      needsClarification: Boolean(
        (parsedTime && parsedTime.isValid === false) ||
        (parsedDate.hasWord && parsedDate.isValid === false) ||
        parsedDate.needsClarification
      )
    };
  }

  if (/^(delete|remove|cancel|hata|hatado|मिटा|हट).*(reminder|yaad|याद)|delete.*(just created|last reminder)/i.test(text)) {
    const title = cleanReminderTitle(text, []);
    return { intent: 'delete_reminder', title };
  }

  if (/^(what|show|list|view|search|find|look\s+for|कौन|बताओ|dikhao|dikha|dhoondh|dhundho).*(reminder|reminders|रिमाइंडर)/i.test(text) ||
      /(reminders do i have|reminders for|reminder.*tomorrow|कल.*रिमाइंडर)/i.test(text)) {
    const parsedDate = parseDateFromText(text, now);
    return {
      intent: 'query_reminders',
      date: parsedDate.hasWord && parsedDate.isValid !== false ? parsedDate.dateISO : null,
      dateNeedsClarification: Boolean(parsedDate.needsClarification)
    };
  }

  if (/(remind|reminder|रिमाइंडर|याद\s*दिला|याद\s*रख|yaad\s*dila|yaad\s*rakh|yaad\s*kara)/i.test(text)) {
    const parsedTime = parseTimeFromText(text, now);
    const parsedDate = parseDateFromText(text, now);
    const language = detectCommandLanguage(text, uiLang);

    const invalidTime = Boolean(parsedTime && parsedTime.isValid === false);
    const invalidDate = Boolean(parsedDate.hasWord && parsedDate.isValid === false);

    const resolvedTime = parsedTime && parsedTime.isValid !== false ? parsedTime.time24 : null;
    const resolvedDate =
      (parsedDate.hasWord && parsedDate.isValid !== false ? parsedDate.dateISO : null) ||
      parsedTime?.relativeDateISO ||
      null;

    const title = cleanReminderTitle(text, [
      parsedTime?.matchedFragment || '',
      parsedDate?.matchedFragment || ''
    ]);

    const missingFields = getMissingReminderFields({
      title,
      date: resolvedDate,
      time: resolvedTime
    });

    return {
      intent: 'create_reminder',
      title,
      date: resolvedDate,
      time: resolvedTime,
      language,
      periodHint: parsedTime?.periodHint || null,
      missingFields,
      needsClarification: missingFields.length > 0 || invalidTime || invalidDate,
      invalidTime,
      invalidDate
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

const LEGACY_INTENT_MAP = {
  create_reminder: 'create_reminder',
  edit_reminder: 'update_reminder',
  update_reminder: 'update_reminder',
  delete_reminder: 'delete_reminder',
  search_reminders: 'query_reminders',
  list_reminders: 'query_reminders',
  query_reminders: 'query_reminders',
  set_date_time: 'update_reminder',
  cancel_operation: 'cancel_operation',
  general_conversation: 'answer',
  answer: 'answer',
  prepare_message: 'prepare_message',
  read_aloud: 'read_aloud',
  open_reminders: 'open_reminders',
  open_help: 'open_help',
  change_language: 'change_language',
  unknown: 'unknown',
  empty: 'unknown'
};

function getRuleIntentType(parsed, text) {
  if (parsed.intent === 'update_reminder') {
    return parsed.date || parsed.time ? 'set_date_time' : 'edit_reminder';
  }
  if (parsed.intent === 'query_reminders' || parsed.intent === 'open_reminders') {
    return /\b(search|find|look\s+for|where\s+is|dhoondh|dhundho)\b/i.test(text)
      ? 'search_reminders'
      : 'list_reminders';
  }
  if (parsed.intent === 'answer') return 'general_conversation';
  return parsed.intent;
}

function getTaskDescription(parsed, text, intent) {
  if (parsed.taskDescription) return parsed.taskDescription;
  if (parsed.title && intent === 'create_reminder') return parsed.title;
  if (
    intent === 'edit_reminder' ||
    intent === 'delete_reminder' ||
    intent === 'search_reminders' ||
    intent === 'set_date_time'
  ) {
    const match = text.match(
      /\b(?:reminder|task)\s+(?:for|about|called|to)?\s*(.+?)(?=\s+(?:to|at|on|tomorrow|today)\b|[?.!,]|$)/i
    );
    return match?.[1]?.trim() || '';
  }
  return '';
}

function getMissingInformation(intent, parsed, taskDescription, reminderId) {
  const missing = [];
  if (intent === 'create_reminder') {
    if (!taskDescription) missing.push('taskDescription');
    if (!parsed.date) missing.push('date');
    if (!parsed.time) missing.push('time');
  }
  if (['edit_reminder', 'delete_reminder', 'set_date_time'].includes(intent) && !reminderId && !taskDescription) {
    missing.push('reminderId');
  }
  if (intent === 'set_date_time') {
    if (!parsed.date && !parsed.time) missing.push('date or time');
  }
  return missing;
}

function buildRuleIntent(text, uiLang, now, options = {}) {
  let parsed = parseVoiceCommand(text, uiLang, now);
  const recentReminder = options.conversationManager?.getLastReminder(options.reminders || []);
  const lastReminderId = options.lastReminderId || recentReminder?.id;
  const recentLists = options.conversationManager?.getLastListedReminderIds() || [];
  if (
    parsed.intent === 'unknown' &&
    (recentLists.length || recentReminder) &&
    /\b(what\s+(else|other)|anything\s+else|aur\s+kaun|aur\s+kya|baaki)\b/i.test(text)
  ) {
    const parsedDate = parseDateFromText(text, now);
    parsed = {
      intent: 'query_reminders',
      date: parsedDate.hasWord && parsedDate.isValid !== false ? parsedDate.dateISO : null,
      dateNeedsClarification: Boolean(parsedDate.needsClarification),
      title: '',
      missingFields: []
    };
  }
  if (
    parsed.intent === 'unknown' &&
    lastReminderId &&
    /^(?:change|edit|update|move|set|make|it\b|that\b|actually\b|no\b|instead\b|same\b|at\b|on\b|for\b|tomorrow|today|tonight|kal|aaj|parso|parson|subah|shaam|sham|raat|\d)/i.test(text)
  ) {
    const parsedTime = parseTimeFromText(text, now);
    const parsedDate = parseDateFromText(text, now);
    if (parsedTime?.isValid !== false && (parsedTime?.time24 || parsedDate.dateISO)) {
      parsed = {
        intent: 'update_reminder',
        date: parsedDate.hasWord && parsedDate.isValid !== false ? parsedDate.dateISO : null,
        time: parsedTime?.time24 || null,
        title: '',
        missingFields: []
      };
    }
  }
  if (['open_reminders', 'query_reminders'].includes(parsed.intent) && !parsed.date) {
    const parsedDate = parseDateFromText(text, now);
    if (parsedDate.hasWord && parsedDate.isValid !== false) parsed.date = parsedDate.dateISO;
  }
  const intent = getRuleIntentType(parsed, text);
  const contextualReference = /\b(that|it|this|last|just created|same)\b|(?:us|wo|wahi)\b/i.test(text);
  const reminderId = parsed.reminderId ||
    (contextualReference && typeof options.lastReminderId === 'string' ? options.lastReminderId : null);
  const taskDescription = getTaskDescription(parsed, text, intent);
  const missingInformation = getMissingInformation(intent, parsed, taskDescription, reminderId);
  const confidence = intent === 'unknown' ? 0.55 : intent === 'general_conversation' ? 0.9 : 0.92;

  return {
    ...parsed,
    intent,
    legacyIntent: LEGACY_INTENT_MAP[intent] || 'unknown',
    action: {
      create_reminder: 'create',
      edit_reminder: 'edit',
      delete_reminder: 'delete',
      search_reminders: 'search',
      list_reminders: 'list',
      set_date_time: 'set_date_time',
      cancel_operation: 'cancel',
      general_conversation: 'conversation'
    }[intent] || intent,
    taskDescription,
    reminderId,
    confidence,
    missingInformation,
    missingFields: parsed.missingFields || [],
    needsClarification: missingInformation.length > 0 || Boolean(parsed.needsClarification),
    rawText: text
  };
}

function normalizeAIResult(aiResult, rawText, fallbackLang, now, options) {
  const intentAliases = {
    update_reminder: aiResult.action === 'set_date_time' ? 'set_date_time' : 'edit_reminder',
    query_reminders: aiResult.action === 'search' ? 'search_reminders' : 'list_reminders',
    answer: 'general_conversation'
  };
  const intent = intentAliases[aiResult.intent] || aiResult.intent;
  const contextualReference = /\b(that|it|this|last|just created|same)\b|(?:us|wo|wahi)\b/i.test(rawText);
  const reminderId = aiResult.reminderId ||
    (contextualReference && typeof options.lastReminderId === 'string' ? options.lastReminderId : null);
  const taskDescription = aiResult.taskDescription || aiResult.title || '';
  const ruleParsed = parseVoiceCommand(rawText, fallbackLang, now);
  const parsed = {
    ...ruleParsed,
    ...aiResult,
    intent,
    legacyIntent: LEGACY_INTENT_MAP[intent] || 'unknown',
    taskDescription,
    title: aiResult.title || taskDescription,
    reminderId,
    missingFields: Array.isArray(aiResult.missingInformation)
      ? aiResult.missingInformation.filter((field) => ['title', 'date', 'time'].includes(field))
      : [],
    needsClarification: aiResult.missingInformation.length > 0,
    rawText
  };
  parsed.missingInformation = getMissingInformation(intent, parsed, taskDescription, reminderId)
    .concat(aiResult.missingInformation.filter((field) => !['taskDescription', 'date', 'time', 'reminderId'].includes(field)));
  parsed.needsClarification ||= parsed.missingInformation.length > 0;
  if (intent === 'create_reminder') {
    parsed.missingFields = [...new Set([
      ...(parsed.missingFields || []),
      ...parsed.missingInformation
        .map((field) => ({ taskDescription: 'title', date: 'date', time: 'time' })[field])
        .filter(Boolean)
    ])];
    parsed.needsClarification = parsed.missingFields.length > 0;
    parsed.language = parsed.language || fallbackLang;
  }
  return parsed;
}

export async function recognizeIntent(rawText, uiLang = 'en', now = new Date(), options = {}) {
  const text = String(rawText || '').trim();
  const recentReminder = options.conversationManager?.getLastReminder(options.reminders || []);
  const recognitionOptions = {
    ...options,
    lastReminderId: options.lastReminderId || recentReminder?.id || null
  };
  const fallback = buildRuleIntent(text, uiLang, now, recognitionOptions);
  if (!text) return fallback;

  const response = await requestAIIntent({
    text,
    language: uiLang,
    now,
    endpoint: options.endpoint,
    fetchImpl: options.fetchImpl,
    timeoutMs: options.timeoutMs,
    context: options.conversationManager?.getAIContext
      ? options.conversationManager.getAIContext({
        reminders: options.reminders || [],
        hasReminderDraft: options.hasReminderDraft
      })
      : {
        hasLastReminder: Boolean(options.lastReminderId),
        lastOperation: options.lastOperation || null,
        hasReminderDraft: Boolean(options.hasReminderDraft),
        hasPendingClarification: false
      },
    preferences: options.preferences?.personalizationEnabled
      ? {
        responseStyle: options.preferences.responseStyle,
        timeFormat: options.preferences.timeFormat,
        dateFormat: options.preferences.dateFormat
      }
      : {}
  });
  const parsed = response
    ? normalizeAIResult(response, text, uiLang, now, recognitionOptions)
    : fallback;

  const normalized = options.conversationManager
    ? options.conversationManager.resolveFollowUp({
      text,
      parsed,
      reminders: recognitionOptions.reminders || [],
      now
    })
    : parsed;
  if (['edit_reminder', 'delete_reminder', 'set_date_time'].includes(normalized.intent) &&
      normalized.confidence < 0.85) {
    normalized.needsClarification = true;
    if (!normalized.missingInformation.includes('confirmation')) {
      normalized.missingInformation.push('confirmation');
    }
  }
  return normalized;
}
