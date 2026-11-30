function validateWith(validate, reminder, ignoreId = null) {
  return validate(reminder, ignoreId);
}

export function createReminderFromDraft({ store, draft, language, validate }) {
  const reminder = {
    title: String(draft?.title || '').trim(),
    date: draft?.date || '',
    time: draft?.time || ''
  };
  const validation = validateWith(validate, reminder);
  if (!validation.valid) return { ok: false, reason: 'invalid', validation };

  const duplicate = store.getReminders().some((item) =>
    String(item.title || '').trim().toLowerCase() === reminder.title.toLowerCase() &&
    item.date === reminder.date &&
    item.time === reminder.time
  );
  if (duplicate) {
    return {
      ok: false,
      reason: 'duplicate',
      validation: { valid: false, errorCode: 'duplicate' }
    };
  }

  const created = store.addReminder({ ...reminder, language });
  const saved = store.getReminders().find((item) =>
    item.id === created.id &&
    item.title === created.title &&
    item.date === created.date &&
    item.time === created.time
  );
  return saved ? { ok: true, reminder: saved } : { ok: false, reason: 'not_saved' };
}

export function updateReminderFromIntent({ store, target, patch, validate }) {
  if (!target?.id) return { ok: false, reason: 'target_missing' };
  const allowedPatch = {};
  for (const key of ['title', 'date', 'time']) {
    if (patch?.[key] !== undefined && patch[key] !== null && patch[key] !== '') {
      allowedPatch[key] = key === 'title' ? String(patch[key]).trim() : patch[key];
    }
  }
  if (!Object.keys(allowedPatch).length) return { ok: false, reason: 'no_changes' };

  const validation = validate({
    title: allowedPatch.title || target.title,
    date: allowedPatch.date || target.date,
    time: allowedPatch.time || target.time
  }, target.id);
  if (!validation.valid) return { ok: false, reason: 'invalid', validation };

  store.updateReminder(target.id, allowedPatch);
  const updated = store.getReminders().find((item) =>
    item.id === target.id &&
    Object.entries(allowedPatch).every(([key, value]) => item[key] === value)
  );
  return updated ? { ok: true, reminder: updated } : { ok: false, reason: 'not_updated' };
}

export function deleteReminderFromIntent({ store, reminderId, confirmed = false }) {
  if (!reminderId) return { ok: false, reason: 'target_missing' };
  const target = store.getReminders().find((item) => item.id === reminderId);
  if (!target) return { ok: false, reason: 'target_missing' };
  if (confirmed !== true) return { ok: false, reason: 'confirmation_required', reminder: target };

  const deleted = store.deleteReminder(reminderId);
  const stillExists = store.getReminders().some((item) => item.id === reminderId);
  return deleted && !stillExists
    ? { ok: true, reminder: deleted }
    : { ok: false, reason: 'not_deleted' };
}

export function findReminderMatches(reminders, { date = null, taskDescription = '', excludeReminderIds = [] } = {}) {
  const task = String(taskDescription || '').trim().toLowerCase();
  const excluded = new Set(excludeReminderIds);
  return (reminders || []).filter((item) =>
    !item.completed &&
    !excluded.has(item.id) &&
    (!date || item.date === date) &&
    (!task || String(item.title || '').toLowerCase().includes(task) || task.includes(String(item.title || '').toLowerCase()))
  );
}
