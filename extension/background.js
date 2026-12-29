/**
 * newHomePage Chrome Extension Background Service Worker (Manifest V3)
 * Schedules system-level chrome.alarms & chrome.notifications for todos
 * so reminders fire reliably even when no newHomePage tab is open.
 */

const STATE_KEY = 'nhp_app_state_v1';
const ALARM_PREFIX = 'nhp-todo:';

function computeTargetTime(item) {
  if (!item || item.done || !item.alarmEnabled) return null;
  if (typeof item.snoozedUntil === 'number' && item.snoozedUntil > Date.now() - 30000) {
    return item.snoozedUntil;
  }
  if (!item.dueDate || !item.remindTime) return null;
  const triggerKey = `${item.dueDate}T${item.remindTime}`;
  if (item.lastAlertedKey === triggerKey) return null;
  const target = new Date(`${item.dueDate}T${item.remindTime}:00`).getTime();
  if (Number.isNaN(target)) return null;
  return target;
}

async function syncAllAlarms() {
  try {
    const res = await chrome.storage.local.get([STATE_KEY]);
    const state = res?.[STATE_KEY];
    const agenda = Array.isArray(state?.data?.agenda) ? state.data.agenda : [];

    const existing = await chrome.alarms.getAll();
    const keep = new Set();
    const now = Date.now();

    for (const item of agenda) {
      const when = computeTargetTime(item);
      if (!when) continue;
      // Only schedule future alarms or missed alarms within last 10 minutes
      if (when < now - 10 * 60 * 1000) continue;
      const alarmName = `${ALARM_PREFIX}${item.id}`;
      keep.add(alarmName);
      await chrome.alarms.create(alarmName, { when: Math.max(now + 1000, when) });
    }

    for (const al of existing) {
      if (al.name.startsWith(ALARM_PREFIX) && !keep.has(al.name)) {
        await chrome.alarms.clear(al.name);
      }
    }
  } catch {
    // ignore storage/alarm sync error
  }
}

chrome.runtime.onInstalled.addListener(() => {
  void syncAllAlarms();
});

chrome.runtime.onStartup.addListener(() => {
  void syncAllAlarms();
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === 'local' && changes[STATE_KEY]) {
    void syncAllAlarms();
  }
});

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (!alarm.name.startsWith(ALARM_PREFIX)) return;
  const todoId = alarm.name.slice(ALARM_PREFIX.length);
  const res = await chrome.storage.local.get([STATE_KEY]);
  const state = res?.[STATE_KEY];
  const agenda = Array.isArray(state?.data?.agenda) ? state.data.agenda : [];
  const item = agenda.find((a) => a.id === todoId);
  if (!item || item.done || !item.alarmEnabled) return;

  const triggerKey =
    typeof item.snoozedUntil === 'number' && item.snoozedUntil > 0
      ? `snooze:${item.snoozedUntil}`
      : `${item.dueDate}T${item.remindTime}`;

  const timeLabel = item.remindTime ? ` (${item.remindTime})` : '';
  const body = item.detail ? `${item.text}\n${item.detail}` : item.text;

  await chrome.notifications.create(`${ALARM_PREFIX}${todoId}`, {
    type: 'basic',
    iconUrl: 'icons/icon-128.png',
    title: `⏰ newHomePage 待办提醒${timeLabel}`,
    message: body.slice(0, 180),
    priority: 2,
    requireInteraction: true,
    buttons: [{ title: '✓ 标记已完成' }, { title: '⏰ 10 分钟后再提醒' }],
  });

  // Mark as alerted so it won't re-fire in a loop
  const nextAgenda = agenda.map((a) =>
    a.id === todoId ? { ...a, lastAlertedKey: triggerKey, snoozedUntil: undefined } : a
  );
  await chrome.storage.local.set({
    [STATE_KEY]: {
      ...state,
      updatedAt: Date.now(),
      data: { ...state.data, agenda: nextAgenda },
    },
  });
});

chrome.notifications.onButtonClicked.addListener(async (notifId, btnIdx) => {
  if (!notifId.startsWith(ALARM_PREFIX)) return;
  const todoId = notifId.slice(ALARM_PREFIX.length);
  const res = await chrome.storage.local.get([STATE_KEY]);
  const state = res?.[STATE_KEY];
  if (!state?.data?.agenda) return;

  const nextAgenda = state.data.agenda.map((a) => {
    if (a.id !== todoId) return a;
    if (btnIdx === 0) {
      return { ...a, done: true, snoozedUntil: undefined };
    }
    return { ...a, snoozedUntil: Date.now() + 10 * 60 * 1000 };
  });

  await chrome.storage.local.set({
    [STATE_KEY]: {
      ...state,
      updatedAt: Date.now(),
      data: { ...state.data, agenda: nextAgenda },
    },
  });
  await chrome.notifications.clear(notifId);
});

chrome.notifications.onClicked.addListener(async (notifId) => {
  if (!notifId.startsWith(ALARM_PREFIX)) return;
  await chrome.notifications.clear(notifId);
  await chrome.tabs.create({ url: chrome.runtime.getURL('index.html') });
});
