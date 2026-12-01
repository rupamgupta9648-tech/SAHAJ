const DEFAULT_TTL_MS = 10 * 60 * 1000;
const MAX_EVENTS = 8;

function isReminderReference(text) {
  return /\b(it|that|this|same|previous|last|other|else|just created|that reminder|previous task)\b|(?:us|wo|wahi)\b/i.test(
    String(text || '')
  );
}

function normalizeText(text) {
  return String(text || '').toLocaleLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
}

function isCurrentReminder(reminder, reminders) {
  return Boolean(reminder && reminders.some((item) => item.id === reminder.id));
}

export class ConversationManager {
  constructor({ ttlMs = DEFAULT_TTL_MS, maxEvents = MAX_EVENTS, now = () => Date.now() } = {}) {
    this.ttlMs = ttlMs;
    this.maxEvents = maxEvents;
    this.now = now;
    this.events = [];
    this.pendingClarification = null;
  }

  expire() {
    const cutoff = this.now() - this.ttlMs;
    this.events = this.events.filter((event) => event.timestamp > cutoff);
    if (this.pendingClarification && this.pendingClarification.timestamp <= cutoff) {
      this.pendingClarification = null;
    }
  }

  rememberReminderAction(action, reminder) {
    if (!reminder?.id) return;
    this.expire();
    this.events.push({
      type: 'reminder',
      action,
      reminderId: reminder.id,
      taskDescription: String(reminder.title || '').slice(0, 160),
      date: reminder.date || null,
      time: reminder.time || null,
      timestamp: this.now()
    });
    this.events = this.events.slice(-this.maxEvents);
  }

  rememberReminderList(reminders, { date = null, taskDescription = '' } = {}) {
    this.expire();
    this.events.push({
      type: 'list',
      reminderIds: (reminders || []).map((item) => item.id).filter(Boolean).slice(0, 50),
      date,
      taskDescription: String(taskDescription || '').slice(0, 160),
      timestamp: this.now()
    });
    this.events = this.events.slice(-this.maxEvents);
  }

  setPendingClarification({ intent, reminderId = null, taskDescription = '', missingInformation = [] } = {}) {
    this.expire();
    this.pendingClarification = {
      intent,
      reminderId,
      taskDescription: String(taskDescription || '').slice(0, 160),
      missingInformation: missingInformation.slice(0, 5),
      timestamp: this.now()
    };
  }

  clearPendingClarification() {
    this.pendingClarification = null;
  }

  getLastReminder(reminders) {
    this.expire();
    for (let index = this.events.length - 1; index >= 0; index -= 1) {
      const event = this.events[index];
      if (event.type !== 'reminder') continue;
      if (event.action === 'delete') return null;
      const reminder = reminders.find((item) => item.id === event.reminderId);
      if (reminder) return reminder;
    }
    return null;
  }

  getLastListedReminderIds() {
    this.expire();
    const event = [...this.events].reverse().find((item) => item.type === 'list');
    return event ? [...event.reminderIds] : [];
  }

  getAIContext({ reminders = [], hasReminderDraft = false } = {}) {
    this.expire();
    const lastEvent = this.events[this.events.length - 1];
    const hasLastReminder = Boolean(this.getLastReminder(reminders));
    const lastOperation = lastEvent?.type === 'reminder'
      ? ({ create: 'create', update: 'update', delete: 'delete' }[lastEvent.action] || null)
      : null;
    return {
      hasLastReminder,
      lastOperation,
      hasReminderDraft: Boolean(hasReminderDraft),
      hasPendingClarification: Boolean(this.pendingClarification)
    };
  }

  getOtherReminderExclusions(reminders) {
    const listedIds = this.getLastListedReminderIds();
    if (listedIds.length) return listedIds;
    const last = this.getLastReminder(reminders);
    return last ? [last.id] : [];
  }

  resolveReminder({ reference = '', reminderId = null, taskDescription = '', reminders = [] } = {}) {
    this.expire();
    if (reminderId) {
      const found = reminders.find((item) => item.id === reminderId);
      return found
        ? { status: 'resolved', reminder: found, candidates: [found] }
        : { status: 'missing', reminder: null, candidates: [] };
    }

    const task = normalizeText(taskDescription);
    if (task) {
      const matches = reminders.filter((item) => {
        const title = normalizeText(item.title);
        return title === task || title.includes(task) || task.includes(title);
      });
      if (matches.length === 1) return { status: 'resolved', reminder: matches[0], candidates: matches };
      if (matches.length > 1) return { status: 'ambiguous', reminder: null, candidates: matches };
    }

    if (!isReminderReference(reference)) {
      return { status: 'missing', reminder: null, candidates: [] };
    }

    const previous = this.getLastReminder(reminders);
    if (previous) return { status: 'resolved', reminder: previous, candidates: [previous] };

    const lastListIds = this.getLastListedReminderIds();
    const listed = reminders.filter((item) => lastListIds.includes(item.id));
    if (listed.length === 1) return { status: 'resolved', reminder: listed[0], candidates: listed };
    if (listed.length > 1) return { status: 'ambiguous', reminder: null, candidates: listed };
    return { status: 'missing', reminder: null, candidates: [] };
  }

  resolveFollowUp({ text = '', parsed = {}, reminders = [], now = new Date() } = {}) {
    this.expire();
    const result = { ...parsed };
    const reference = isReminderReference(text);
    const isReminderAction = ['edit_reminder', 'delete_reminder', 'set_date_time'].includes(result.intent);
    const pending = this.pendingClarification;
    if (pending?.intent === 'delete_reminder' && pending.missingInformation.includes('confirmation')) {
      if (/^(yes|yeah|yep|confirm|delete it|haan|han|ha|kar do|हाँ|हां|जी)$/i.test(String(text).trim())) {
        const target = this.resolveReminder({ reminderId: pending.reminderId, reminders });
        this.clearPendingClarification();
        return target.status === 'resolved'
          ? {
            ...result,
            intent: 'delete_reminder',
            legacyIntent: 'delete_reminder',
            action: 'delete',
            reminderId: target.reminder.id,
            taskDescription: target.reminder.title,
            title: target.reminder.title,
            confidence: 0.99,
            confirmed: true,
            needsClarification: false,
            missingInformation: []
          }
          : { ...result, intent: 'unknown', legacyIntent: 'unknown', needsClarification: true };
      }
      if (/^(no|nope|cancel|stop|nahi|nahin|mat karo|नहीं|नही|रद्द)$/i.test(String(text).trim())) {
        this.clearPendingClarification();
        return {
          ...result,
          intent: 'cancel_operation',
          legacyIntent: 'cancel_operation',
          action: 'cancel',
          confidence: 0.99,
          needsClarification: false,
          missingInformation: []
        };
      }
    }
    const pendingContinuation = pending && (
      result.intent === pending.intent ||
      (pending.intent === 'edit_reminder' && result.intent === 'set_date_time') ||
      ['unknown', 'general_conversation'].includes(result.intent)
    );
    let target = pendingContinuation && pending.reminderId
      ? this.resolveReminder({ reminderId: pending.reminderId, reminders })
      : isReminderAction
      ? this.resolveReminder({
        reference: text,
        reminderId: parsed.reminderId,
        taskDescription: parsed.taskDescription || parsed.title,
        reminders
      })
      : { status: 'missing', reminder: null, candidates: [] };

    if (reference && isReminderAction && !pendingContinuation) {
      result.referenceStatus = target.status;
      if (target.status === 'resolved') {
        result.reminderId = target.reminder.id;
        result.taskDescription = target.reminder.title;
        if (result.intent === 'set_date_time' || result.intent === 'edit_reminder') {
          result.title = target.reminder.title;
          result.date = result.date || target.reminder.date;
          result.time = result.time || target.reminder.time;
        }
      } else if (['edit_reminder', 'delete_reminder', 'set_date_time'].includes(result.intent)) {
        result.needsClarification = true;
        result.missingInformation = [...new Set([...(result.missingInformation || []), 'reminderId'])];
      }
    }

    if (pending && pendingContinuation && ['unknown', 'general_conversation'].includes(result.intent)) {
      const taskCandidate = reminders.filter((item) => normalizeText(item.title) === normalizeText(text));
      if (pending.reminderId) {
        const reminder = reminders.find((item) => item.id === pending.reminderId);
        target = reminder
          ? { status: 'resolved', reminder, candidates: [reminder] }
          : { status: 'missing', reminder: null, candidates: [] };
      } else if (taskCandidate.length === 1) {
        target = { status: 'resolved', reminder: taskCandidate[0], candidates: taskCandidate };
      } else if (taskCandidate.length > 1) {
        target = { status: 'ambiguous', reminder: null, candidates: taskCandidate };
      } else {
        const pendingTime = parseFollowUpTime(text);
        const pendingDate = parseFollowUpDate(text, now);
        if (pendingTime || pendingDate) {
          target = this.resolveReminder({
            reference: 'that reminder',
            reminderId: pending.reminderId,
            taskDescription: pending.taskDescription,
            reminders
          });
        }
      }

      if (target.status === 'resolved') {
        result.intent = pending.intent;
        result.legacyIntent = pending.intent === 'edit_reminder' ? 'update_reminder' : pending.intent;
        result.action = pending.intent === 'edit_reminder' ? 'edit' : pending.intent.replace('_reminder', '');
        result.reminderId = target.reminder.id;
        result.taskDescription = target.reminder.title;
        result.title = target.reminder.title;
        const time = parseFollowUpTime(text);
        const date = parseFollowUpDate(text, now);
        if (time) result.time = time;
        if (date) result.date = date;
        result.confidence = 0.9;
        if (pending.intent === 'delete_reminder') {
          this.setPendingClarification({
            intent: 'delete_reminder',
            reminderId: target.reminder.id,
            taskDescription: target.reminder.title,
            missingInformation: ['confirmation']
          });
          result.confirmed = false;
          result.needsClarification = false;
          result.missingInformation = [];
        } else {
          result.needsClarification = !time && !date && pending.intent === 'edit_reminder';
          result.missingInformation = result.needsClarification ? ['date or time'] : [];
          this.clearPendingClarification();
        }
      } else {
        result.needsClarification = true;
        result.referenceStatus = target.status;
      }
    } else if (pendingContinuation && target.status === 'resolved' && isReminderAction) {
      result.reminderId = target.reminder.id;
      result.taskDescription = target.reminder.title;
      result.title = target.reminder.title;
      const time = parseFollowUpTime(text);
      const date = parseFollowUpDate(text, now);
      if (time) result.time = time;
      if (date) result.date = date;
      result.needsClarification = !time && !date && pending.intent === 'edit_reminder';
      result.missingInformation = result.needsClarification ? ['date or time'] : [];
      if (!result.needsClarification && pending.intent !== 'delete_reminder') this.clearPendingClarification();
    }

    if (result.intent === 'set_date_time' && (!result.date && !result.time)) {
      const time = parseFollowUpTime(text);
      const date = parseFollowUpDate(text, now);
      if (time) result.time = time;
      if (date) result.date = date;
    }

    if (/\b(other|else|aur|baaki|baki)\b/i.test(text) && result.intent === 'list_reminders') {
      result.excludeReminderIds = this.getOtherReminderExclusions(reminders);
    }

    return result;
  }

  clear() {
    this.events = [];
    this.pendingClarification = null;
  }
}

function parseFollowUpTime(text) {
  const match = String(text).match(/\b(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)?\b/i);
  if (!match) return null;
  let hour = Number(match[1]);
  const minute = Number(match[2] || 0);
  const meridiem = (match[3] || '').toLowerCase();
  if (minute > 59 || hour > (meridiem ? 12 : 23)) return null;
  if (meridiem.startsWith('p') && hour < 12) hour += 12;
  if (meridiem.startsWith('a') && hour === 12) hour = 0;
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

function parseFollowUpDate(text, now) {
  if (/\b(tomorrow|kal)\b/i.test(text)) {
    const target = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    return `${target.getFullYear()}-${String(target.getMonth() + 1).padStart(2, '0')}-${String(target.getDate()).padStart(2, '0')}`;
  }
  if (/\b(today|aaj)\b/i.test(text)) {
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }
  return null;
}
