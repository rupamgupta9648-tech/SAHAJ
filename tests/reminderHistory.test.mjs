import test from 'node:test';
import assert from 'node:assert/strict';
import { buildReminderDashboard, createStore, filterReminderHistory } from '../js/store.js';
import { renderReminderHistoryScreen } from '../js/screens/reminderHistory.js';

function createMemoryStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: (key) => values.delete(key)
  };
}

test('reminder creation, edit, completion, reopening, deletion and restore persist history', () => {
  const storage = createMemoryStorage();
  const store = createStore(storage);
  const created = store.addReminder({
    title: 'Take medicine',
    date: '2099-01-02',
    time: '09:30',
    language: 'en'
  });
  assert.equal(created.category, 'health');

  store.updateReminder(created.id, {
    title: 'Doctor appointment',
    date: '2099-01-03',
    time: '10:00',
    category: 'appointments'
  });
  store.updateReminder(created.id, { completed: true });
  store.updateReminder(created.id, { completed: false });
  const deleted = store.deleteReminder(created.id);
  store.restoreReminder(deleted);

  const events = store.getReminderHistory();
  assert.deepEqual(events.map((event) => event.type).sort(), [
    'completed',
    'created',
    'deleted',
    'edited',
    'reopened',
    'restored'
  ]);
  const edit = events.find((event) => event.type === 'edited');
  assert.deepEqual(edit.changes, {
    title: { from: 'Take medicine', to: 'Doctor appointment' },
    date: { from: '2099-01-02', to: '2099-01-03' },
    time: { from: '09:30', to: '10:00' },
    category: { from: 'health', to: 'appointments' }
  });
  assert.ok(events.every((event) => Number.isFinite(event.occurredAt)));

  const refreshedStore = createStore(storage);
  assert.equal(refreshedStore.getReminders().length, 1);
  assert.deepEqual(
    refreshedStore.getReminderHistory().map((event) => event.id).sort(),
    events.map((event) => event.id).sort()
  );
});

test('history does not duplicate no-op edits, duplicate deletes or repeated overdue scans', () => {
  const store = createStore(createMemoryStorage());
  const reminder = store.addReminder({
    title: 'Old medicine',
    date: '2000-01-01',
    time: '09:00'
  });
  store.updateReminder(reminder.id, { title: reminder.title });
  store.getReminderHistory();
  store.getReminderHistory();

  const beforeDelete = store.getReminderHistory();
  assert.equal(beforeDelete.filter((event) => event.type === 'overdue').length, 1);
  store.deleteReminder(reminder.id);
  store.deleteReminder(reminder.id);
  const afterDelete = store.getReminderHistory();
  assert.equal(afterDelete.filter((event) => event.type === 'deleted').length, 1);
  assert.equal(afterDelete.filter((event) => event.type === 'overdue').length, 1);
  assert.equal(afterDelete.filter((event) => event.type === 'edited').length, 0);
});

test('history records legacy reminders and completed reminders during local migration', () => {
  const legacyReminder = {
    id: 'legacy-1',
    title: 'Call the doctor',
    date: '2099-01-01',
    time: '09:00',
    completed: true,
    completedAt: '2025-01-02T03:04:05.000Z',
    createdAt: '2025-01-01T03:04:05.000Z'
  };
  const storage = createMemoryStorage({ sahaj_reminders: JSON.stringify([legacyReminder]) });
  const store = createStore(storage);
  const history = store.getReminderHistory();
  assert.equal(history.filter((event) => event.type === 'created').length, 1);
  assert.equal(history.filter((event) => event.type === 'completed').length, 1);
  assert.equal(history.find((event) => event.type === 'created').occurredAt, Date.parse(legacyReminder.createdAt));
  assert.equal(history.find((event) => event.type === 'completed').occurredAt, Date.parse(legacyReminder.completedAt));
});

test('clearing reminder history preserves reminders and does not backfill old or overdue events', () => {
  const storage = createMemoryStorage();
  const store = createStore(storage);
  const reminder = store.addReminder({
    title: 'Old reminder',
    date: '2000-01-01',
    time: '09:00'
  });
  assert.ok(store.getReminderHistory().length > 0);

  assert.deepEqual(store.clearReminderHistory(), { ok: true, reason: null });
  assert.deepEqual(store.getReminders().map((item) => item.id), [reminder.id]);
  assert.deepEqual(store.getReminderHistory(), []);
  assert.deepEqual(createStore(storage).getReminderHistory(), []);
  assert.deepEqual(createStore(storage).getReminders().map((item) => item.id), [reminder.id]);

  const newReminder = store.addReminder({
    title: 'New reminder',
    date: '2099-01-01',
    time: '10:00'
  });
  assert.deepEqual(store.getReminderHistory().map((event) => event.reminderId), [newReminder.id]);
});

test('history clearing reports storage failures and keeps existing events', () => {
  const values = new Map();
  let failHistoryWrite = false;
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem(key, value) {
      if (failHistoryWrite && key === 'sahaj_reminder_history') throw new Error('Storage unavailable');
      values.set(key, String(value));
    },
    removeItem: (key) => values.delete(key)
  };
  const store = createStore(storage);
  store.addReminder({ title: 'Call Rahul', date: '2099-01-01', time: '10:00' });
  const before = store.getReminderHistory();

  failHistoryWrite = true;
  assert.deepEqual(store.clearReminderHistory(), { ok: false, reason: 'storage_write_failed' });
  failHistoryWrite = false;
  assert.deepEqual(store.getReminderHistory(), before);
});

test('history filters by search, event date, status, category and sort order', () => {
  const events = [
    {
      id: 'h1', title: 'Take medicine', type: 'created', category: 'health',
      occurredAt: new Date(2026, 10, 29, 10).getTime(), date: '2026-12-01', time: '09:00'
    },
    {
      id: 'h2', title: 'Dentist appointment', type: 'edited', category: 'appointments',
      occurredAt: new Date(2026, 10, 30, 10).getTime(), date: '2026-12-02', time: '11:00'
    },
    {
      id: 'h3', title: 'Take medicine', type: 'completed', category: 'health',
      occurredAt: new Date(2026, 10, 30, 11).getTime(), date: '2026-12-01', time: '09:00'
    }
  ];

  assert.deepEqual(filterReminderHistory(events, { search: 'dentist' }).map((event) => event.id), ['h2']);
  assert.deepEqual(filterReminderHistory(events, { status: 'completed' }).map((event) => event.id), ['h3']);
  assert.deepEqual(filterReminderHistory(events, { category: 'health' }).map((event) => event.id), ['h3', 'h1']);
  assert.deepEqual(filterReminderHistory(events, {
    date: '2026-11-30',
    sort: 'oldest'
  }).map((event) => event.id), ['h2', 'h3']);
  assert.deepEqual(filterReminderHistory(events, { sort: 'oldest' }).map((event) => event.id), ['h1', 'h2', 'h3']);
});

test('dashboard analytics use stored reminders and history, with status/date/search filters', () => {
  const now = new Date(2026, 11, 1, 10, 0);
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 9).getTime();
  const reminders = [
    { id: 'done', title: 'Doctor visit', date: today, time: '09:00', completed: true },
    { id: 'pending', title: 'Call Rahul', date: '2026-12-02', time: '17:00', completed: false },
    { id: 'late', title: 'Read book', date: '2026-11-30', time: '08:00', completed: false }
  ];
  const events = [
    { id: 'a', reminderId: 'done', title: 'Doctor visit', type: 'created', category: 'health', occurredAt: yesterday, date: today, time: '09:00' },
    { id: 'b', reminderId: 'done', title: 'Doctor visit', type: 'completed', category: 'health', occurredAt: now.getTime(), date: today, time: '09:00' },
    { id: 'c', reminderId: 'pending', title: 'Call Rahul', type: 'created', category: 'personal', occurredAt: now.getTime(), date: '2026-12-02', time: '17:00' },
    { id: 'd', reminderId: 'late', title: 'Read book', type: 'overdue', category: 'personal', occurredAt: now.getTime(), date: '2026-11-30', time: '08:00' },
    { id: 'f', reminderId: 'removed', title: 'Old task', type: 'created', category: 'other', occurredAt: yesterday, date: today, time: '12:00' },
    { id: 'e', reminderId: 'removed', title: 'Old task', type: 'deleted', category: 'other', occurredAt: now.getTime(), date: today, time: '12:00' }
  ];
  const dashboard = buildReminderDashboard(reminders, events, { now });
  assert.deepEqual(dashboard.metrics, {
    totalCreated: 4,
    completed: 1,
    pending: 1,
    overdue: 1
  });
  assert.equal(dashboard.filteredEventCount, 6);
  assert.equal(dashboard.activity.length, 7);
  assert.equal(dashboard.activity.reduce((total, item) => total + item.count, 0), 6);
  assert.equal(dashboard.recentEvents.length, 6);
  assert.equal(dashboard.recentEvents.find((event) => event.id === 'e').reminderStatus, 'deleted');

  const completed = buildReminderDashboard(reminders, events, { now, status: 'completed' });
  assert.equal(completed.filteredEventCount, 2);
  const search = buildReminderDashboard(reminders, events, { now, search: 'Rahul' });
  assert.deepEqual(search.recentEvents.map((event) => event.id), ['c']);
  const date = buildReminderDashboard(reminders, events, { now, date: today });
  assert.equal(date.activity.length, 1);
  assert.equal(date.filteredEventCount, 4);
});

test('dashboard handles empty and large histories without inventing counts or rendering every event', () => {
  const now = new Date(2026, 11, 1, 10, 0);
  const empty = buildReminderDashboard([], [], { now });
  assert.deepEqual(empty.metrics, { totalCreated: 0, completed: 0, pending: 0, overdue: 0 });
  assert.equal(empty.activity.every((day) => day.count === 0), true);
  assert.equal(empty.recentEvents.length, 0);

  const events = Array.from({ length: 4000 }, (_, index) => ({
    id: `event-${index}`,
    reminderId: `reminder-${index}`,
    title: `Task ${index}`,
    type: 'created',
    category: 'other',
    occurredAt: new Date(now.getFullYear(), now.getMonth(), now.getDate() - (index % 7), 8).getTime(),
    date: '2026-12-01',
    time: '09:00'
  }));
  const large = buildReminderDashboard([], events, { now });
  assert.equal(large.metrics.totalCreated, 4000);
  assert.equal(large.filteredEventCount, 4000);
  assert.equal(large.recentEvents.length, 10);
  assert.equal(large.activity.reduce((total, item) => total + item.count, 0), 4000);
});

test('completed reminder cleanup records deletion events', () => {
  const store = createStore(createMemoryStorage());
  const reminder = store.addReminder({
    title: 'Read',
    date: '2099-01-02',
    time: '10:00'
  });
  store.updateReminder(reminder.id, { completed: true });
  assert.equal(store.clearCompletedReminders(), 1);
  assert.ok(store.getReminderHistory().some((event) =>
    event.type === 'deleted' && event.reason === 'cleared_completed'
  ));
});

test('history screen renders localized accessible filters and event details', () => {
  const noop = () => {};
  const events = [{
    id: 'event-1',
    reminderId: 'reminder-1',
    title: 'Take medicine',
    date: '2099-01-02',
    time: '09:30',
    category: 'health',
    type: 'created',
    occurredAt: new Date(2026, 10, 30, 10).getTime()
  }];
  for (const lang of ['en', 'hi', 'hinglish']) {
    const dashboard = buildReminderDashboard([{
      id: 'reminder-1', title: 'Take medicine', date: '2099-01-02', time: '09:30', completed: false
    }], events, { now: new Date(2026, 10, 30, 11) });
    const view = renderReminderHistoryScreen({
      lang,
      dashboard,
      filters: { search: '', date: '', status: 'all', category: 'all', sort: 'newest' },
      onApplyFilters: noop,
      onResetFilters: noop,
      onBack: noop
    });
    assert.match(view.html, /history-heading/);
    assert.match(view.html, /history-search/);
    assert.match(view.html, /history-category/);
    assert.match(view.html, /Take medicine/);
    assert.match(view.html, /history-event-created/);
    assert.match(view.html, /history-dashboard-heading/);
    assert.match(view.html, /history-activity-chart/);
    assert.match(view.html, /historyMetricCreated|Total created|कुल बनाए/);
  }
});

test('history dashboard renders real zero metrics and activity empty state', () => {
  const dashboard = buildReminderDashboard([], [], { now: new Date(2026, 10, 30) });
  const view = renderReminderHistoryScreen({
    lang: 'en',
    dashboard,
    filters: { search: '', date: '', status: 'all', category: 'all', sort: 'newest' },
    onApplyFilters() {},
    onResetFilters() {},
    onBack() {}
  });
  assert.match(view.html, />0</);
  assert.match(view.html, /No reminder activity in this period/);
  assert.match(view.html, /No history to show yet/);
  assert.doesNotMatch(view.html, /history-activity-bar/);
});
