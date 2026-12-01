import { t } from '../i18n.js';
import { REMINDER_CATEGORIES } from '../store.js';
import { escapeHTML, formatCalendarDate, formatFriendlyDate, formatTime } from '../utils.js';
import { icons } from '../icons.js';

function formatEventTime(timestamp, language, preferences) {
  const occurredAt = new Date(timestamp);
  const eventDate = `${occurredAt.getFullYear()}-${String(occurredAt.getMonth() + 1).padStart(2, '0')}-${String(occurredAt.getDate()).padStart(2, '0')}`;
  const time = `${String(occurredAt.getHours()).padStart(2, '0')}:${String(occurredAt.getMinutes()).padStart(2, '0')}`;
  return `${formatCalendarDate(eventDate, language, preferences.dateFormat)} ${formatTime(time, preferences.timeFormat)}`;
}

function changeSummary(event, language) {
  const changes = event.changes || {};
  const parts = Object.entries(changes).map(([field, change]) => {
    const label = t(language, `historyField_${field}`);
    const from = change.from ? t(language, `reminderCategory_${change.from}`) : '';
    const to = field === 'category' ? t(language, `reminderCategory_${change.to}`) : change.to;
    return `${label}: ${from || '—'} → ${to || '—'}`;
  });
  return parts.length
    ? `<p class="history-change">${escapeHTML(parts.join(' · '))}</p>`
    : '';
}

function eventSchedule(event, language, preferences) {
  const date = formatFriendlyDate(event.date, language, preferences.dateFormat);
  const time = formatTime(event.time, preferences.timeFormat);
  return [date, time].filter(Boolean).join(' · ');
}

export function renderReminderHistoryScreen({
  lang,
  preferences = { dateFormat: 'locale', timeFormat: '12h' },
  dashboard,
  filters,
  onApplyFilters,
  onResetFilters,
  onBack
}) {
  const categoryOptions = REMINDER_CATEGORIES.map((category) =>
    `<option value="${category}" ${filters.category === category ? 'selected' : ''}>${escapeHTML(t(lang, `reminderCategory_${category}`))}</option>`
  ).join('');
  const { metrics, activity, recentEvents, filteredEventCount } = dashboard;
  const maxActivity = Math.max(1, ...activity.map((day) => day.count));
  const activityChart = activity.some((day) => day.count > 0)
    ? `<div class="history-activity-chart" role="list" aria-label="${escapeHTML(t(lang, 'historyActivityDescription'))}">
        ${activity.map((day) => {
          const height = day.count ? Math.max(8, Math.round(day.count / maxActivity * 100)) : 0;
          const accessibleLabel = `${formatCalendarDate(day.date, lang, preferences.dateFormat)}: ${t(lang, 'historyResultCount').replace('{count}', String(day.count))}`;
          return `<div class="history-activity-column" role="listitem" aria-label="${escapeHTML(accessibleLabel)}">
            <span class="history-activity-count">${day.count}</span>
            <span class="history-activity-track"><span class="history-activity-bar" style="height:${height}%"></span></span>
            <span class="history-activity-date">${escapeHTML(formatCalendarDate(day.date, lang, preferences.dateFormat))}</span>
          </div>`;
        }).join('')}
      </div>`
    : `<p class="text-support history-chart-empty">${escapeHTML(t(lang, 'historyActivityEmpty'))}</p>`;
  const cards = recentEvents.length
    ? `<div class="history-list">
        ${recentEvents.map((event) => `
          <article class="surface-card history-card">
            <div class="history-card-heading">
              <span class="history-event-badge history-event-${escapeHTML(event.type)}">${escapeHTML(t(lang, `historyEvent_${event.type}`))}</span>
              <div class="history-event-meta">
                <span class="history-current-status">${escapeHTML(t(lang, `historyReminderStatus_${event.reminderStatus}`))}</span>
                <time datetime="${escapeHTML(new Date(event.occurredAt).toISOString())}">${escapeHTML(formatEventTime(event.occurredAt, lang, preferences))}</time>
              </div>
            </div>
            <h2 class="heading-section">${escapeHTML(event.title)}</h2>
            <div class="reminder-meta">
              ${eventSchedule(event, lang, preferences) ? `<span class="reminder-meta-item">${icons.calendar}<span>${escapeHTML(eventSchedule(event, lang, preferences))}</span></span>` : ''}
              <span class="history-category">${escapeHTML(t(lang, `reminderCategory_${event.category}`))}</span>
            </div>
            ${changeSummary(event, lang)}
          </article>
        `).join('')}
      </div>`
    : `<div class="surface-card empty-state-card history-empty">
        <div class="empty-state-icon" aria-hidden="true">${icons.clock}</div>
        <h2 class="heading-section">${escapeHTML(t(lang, 'historyEmptyHeading'))}</h2>
        <p class="text-body text-support">${escapeHTML(t(lang, 'historyEmptySupport'))}</p>
      </div>`;

  return {
    html: `
      <section class="screen-container history-screen" aria-labelledby="history-heading">
        <button type="button" class="btn btn-ghost history-back" id="history-back-btn">
          ${icons.arrowLeft}<span>${escapeHTML(t(lang, 'back'))}</span>
        </button>
        <header class="screen-header-block">
          <h1 id="history-heading" class="heading-display">${escapeHTML(t(lang, 'historyHeading'))}</h1>
          <p class="text-body text-support">${escapeHTML(t(lang, 'historySupport'))}</p>
        </header>

        <form class="surface-card history-filters" id="history-filter-form">
          <div class="form-field history-search-field">
            <label for="history-search" class="form-label">${escapeHTML(t(lang, 'historySearchLabel'))}</label>
            <input id="history-search" name="search" type="search" class="form-input" value="${escapeHTML(filters.search)}" placeholder="${escapeHTML(t(lang, 'historySearchPlaceholder'))}" />
          </div>
          <div class="history-filter-grid">
            <div class="form-field">
              <label for="history-date" class="form-label">${escapeHTML(t(lang, 'historyDateLabel'))}</label>
              <input id="history-date" name="date" type="date" class="form-input" value="${escapeHTML(filters.date)}" />
            </div>
            <div class="form-field">
              <label for="history-status" class="form-label">${escapeHTML(t(lang, 'historyStatusLabel'))}</label>
              <select id="history-status" name="status" class="form-input">
                <option value="all" ${filters.status === 'all' ? 'selected' : ''}>${escapeHTML(t(lang, 'historyFilterAll'))}</option>
                ${['upcoming', 'completed', 'overdue', 'deleted'].map((status) => `<option value="${status}" ${filters.status === status ? 'selected' : ''}>${escapeHTML(t(lang, `historyReminderStatus_${status}`))}</option>`).join('')}
              </select>
            </div>
            <div class="form-field">
              <label for="history-category" class="form-label">${escapeHTML(t(lang, 'historyCategoryLabel'))}</label>
              <select id="history-category" name="category" class="form-input">
                <option value="all" ${filters.category === 'all' ? 'selected' : ''}>${escapeHTML(t(lang, 'historyFilterAll'))}</option>
                ${categoryOptions}
              </select>
            </div>
            <div class="form-field">
              <label for="history-sort" class="form-label">${escapeHTML(t(lang, 'historySortLabel'))}</label>
              <select id="history-sort" name="sort" class="form-input">
                <option value="newest" ${filters.sort === 'newest' ? 'selected' : ''}>${escapeHTML(t(lang, 'historyNewest'))}</option>
                <option value="oldest" ${filters.sort === 'oldest' ? 'selected' : ''}>${escapeHTML(t(lang, 'historyOldest'))}</option>
              </select>
            </div>
          </div>
          <div class="history-filter-actions">
            <button type="submit" class="btn btn-primary">${escapeHTML(t(lang, 'historyApply'))}</button>
            <button type="button" id="history-reset-btn" class="btn btn-secondary">${escapeHTML(t(lang, 'historyReset'))}</button>
          </div>
        </form>

        <section class="history-dashboard" aria-labelledby="history-dashboard-heading">
          <h2 id="history-dashboard-heading" class="heading-section">${escapeHTML(t(lang, 'historyDashboardHeading'))}</h2>
          <div class="history-metrics" aria-label="${escapeHTML(t(lang, 'historyDashboardHeading'))}">
            ${[
              ['historyMetricCreated', metrics.totalCreated, 'created'],
              ['historyMetricCompleted', metrics.completed, 'completed'],
              ['historyMetricPending', metrics.pending, 'upcoming'],
              ['historyMetricOverdue', metrics.overdue, 'overdue']
            ].map(([label, count, kind]) => `<article class="surface-card history-metric history-metric-${kind}">
              <span class="history-metric-label">${escapeHTML(t(lang, label))}</span>
              <strong class="history-metric-value">${count}</strong>
            </article>`).join('')}
          </div>
          <section class="surface-card history-activity" aria-labelledby="history-activity-heading">
            <h3 id="history-activity-heading" class="heading-section">${escapeHTML(t(lang, 'historyActivityHeading'))}</h3>
            ${activityChart}
          </section>
        </section>

        <div class="history-recent-heading">
          <h2 class="heading-section">${escapeHTML(t(lang, 'historyRecentHeading'))}</h2>
          <p class="history-result-count" role="status">${escapeHTML(t(lang, 'historyResultCount').replace('{count}', String(filteredEventCount)))}</p>
        </div>
        ${cards}
        <div class="notice-box info" role="note">${icons.info}<span>${escapeHTML(t(lang, 'historyLocalNote'))}</span></div>
      </section>
    `,
    mount(container) {
      container.querySelector('#history-back-btn')?.addEventListener('click', onBack);
      container.querySelector('#history-filter-form')?.addEventListener('submit', (event) => {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        onApplyFilters(Object.fromEntries(formData.entries()));
      });
      container.querySelectorAll('#history-status, #history-category, #history-sort, #history-date').forEach((input) => {
        input.addEventListener('change', () => {
          const form = container.querySelector('#history-filter-form');
          const formData = new FormData(form);
          onApplyFilters(Object.fromEntries(formData.entries()));
        });
      });
      container.querySelector('#history-reset-btn')?.addEventListener('click', onResetFilters);
    }
  };
}
