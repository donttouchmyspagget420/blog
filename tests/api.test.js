import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { addDaysISO } from '../src/date.js';

let server;
let base;
let dbModule;
let tempDir;
let today;

async function api(pathname, { method = 'GET', body } = {}) {
  const response = await fetch(`${base}${pathname}`, {
    method,
    headers: body === undefined ? undefined : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  let json = null;
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
  }
  return { status: response.status, body: json, text };
}

before(async () => {
  tempDir = mkdtempSync(path.join(os.tmpdir(), 'orbita-api-'));
  process.env.DB_PATH = path.join(tempDir, 'test.db');
  process.env.NEWS_CACHE_TTL_MS = '600000';

  const { createApp } = await import('../src/app.js');
  dbModule = await import('../src/db.js');
  const app = createApp();
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', resolve);
  });
  base = `http://127.0.0.1:${server.address().port}`;

  const health = await api('/api/health');
  assert.equal(health.status, 200);
  today = health.body.today;
});

after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  dbModule?.closeDb();
  if (tempDir) rmSync(tempDir, { recursive: true, force: true });
});

test('health endpoint and empty profile', async () => {
  const health = await api('/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.body.ok, true);
  assert.match(today, /^\d{4}-\d{2}-\d{2}$/);

  const profile = await api('/api/profile');
  assert.equal(profile.status, 200);
  assert.equal(profile.body.profile.displayName, '');
  assert.equal(profile.body.profile.birthDate, null);
  assert.deepEqual(profile.body.profile.interests, []);
  assert.equal(profile.body.age, null);
  assert.equal(profile.body.zodiac, null);
  assert.ok(profile.body.interests.length >= 10);
});

test('profile validation rejects a future or impossible birth date', async () => {
  const future = addDaysISO(today, 1);
  const response = await api('/api/profile', {
    method: 'PUT',
    body: { displayName: 'Тест', birthDate: future, interests: [] },
  });
  assert.equal(response.status, 400);
  assert.equal(response.body.error.code, 'VALIDATION_ERROR');
  assert.ok(response.body.error.details.birthDate);

  const impossible = await api('/api/profile', {
    method: 'PUT',
    body: { displayName: 'Тест', birthDate: '2026-02-30', interests: [] },
  });
  assert.equal(impossible.status, 400);
  assert.ok(impossible.body.error.details.birthDate);
});

test('profile is saved, normalized and persists', async () => {
  const saved = await api('/api/profile', {
    method: 'PUT',
    body: {
      displayName: '  Алексей  ',
      birthDate: '1990-01-15',
      interests: ['technology', 'technology', 'bogus', 'science'],
    },
  });
  assert.equal(saved.status, 200);
  assert.equal(saved.body.profile.displayName, 'Алексей');
  assert.equal(saved.body.profile.birthDate, '1990-01-15');
  assert.deepEqual(saved.body.profile.interests, ['technology', 'science']);
  assert.equal(saved.body.zodiac.key, 'capricorn');
  assert.equal(typeof saved.body.age, 'number');
  assert.ok(saved.body.age >= 0);

  const reloaded = await api('/api/profile');
  assert.deepEqual(reloaded.body.profile, saved.body.profile);
  assert.equal(reloaded.body.zodiac.key, 'capricorn');
});

test('habits can be created, validated and listed', async () => {
  const empty = await api(`/api/habits?date=${today}`);
  assert.equal(empty.status, 200);
  assert.deepEqual(empty.body.habits, []);
  assert.deepEqual(empty.body.summary, { done: 0, total: 0 });

  const first = await api('/api/habits', {
    method: 'POST',
    body: { name: '  Прогулка  ', color: '#2f6f5e' },
  });
  assert.equal(first.status, 201);
  assert.equal(first.body.habit.name, 'Прогулка');
  assert.equal(first.body.habit.color, '#2f6f5e');

  const duplicate = await api('/api/habits', {
    method: 'POST',
    body: { name: 'прогулка', color: '#e45431' },
  });
  assert.equal(duplicate.status, 409);
  assert.equal(duplicate.body.error.code, 'DUPLICATE_HABIT');

  const invalid = await api('/api/habits', {
    method: 'POST',
    body: { name: 'x', color: 'not-a-color' },
  });
  assert.equal(invalid.status, 400);
  assert.ok(invalid.body.error.details.name);
  assert.ok(invalid.body.error.details.color);

  const second = await api('/api/habits', {
    method: 'POST',
    body: { name: 'Читать книгу', color: '#355c9a' },
  });
  assert.equal(second.status, 201);

  const list = await api(`/api/habits?date=${today}`);
  assert.equal(list.body.habits.length, 2);
  assert.deepEqual(list.body.summary, { done: 0, total: 2 });
  assert.equal(list.body.habits[0].history.length, 30);
});

test('marks follow the selected calendar day', async () => {
  const habits = await api(`/api/habits?date=${today}`);
  const [first, second] = habits.body.habits;
  const yesterday = addDaysISO(today, -1);

  const markToday = await api(`/api/habits/${first.id}/toggle`, {
    method: 'POST',
    body: { date: today, done: true },
  });
  assert.equal(markToday.status, 200);
  assert.equal(markToday.body.done, true);

  const todayView = await api(`/api/habits?date=${today}`);
  const todayFirst = todayView.body.habits.find((habit) => habit.id === first.id);
  const todaySecond = todayView.body.habits.find((habit) => habit.id === second.id);
  assert.equal(todayFirst.done, true);
  assert.equal(todaySecond.done, false);
  assert.deepEqual(todayView.body.summary, { done: 1, total: 2 });
  assert.deepEqual(todayView.body.todaySummary, { date: today, done: 1, total: 2 });

  const markYesterday = await api(`/api/habits/${first.id}/toggle`, {
    method: 'POST',
    body: { date: yesterday, done: true },
  });
  assert.equal(markYesterday.status, 200);

  const yesterdayView = await api(`/api/habits?date=${yesterday}`);
  const yesterdayFirst = yesterdayView.body.habits.find((habit) => habit.id === first.id);
  assert.equal(yesterdayFirst.done, true);
  assert.deepEqual(yesterdayView.body.summary, { done: 1, total: 2 });
  // The hero card always summarizes the real today, not the selected day.
  assert.deepEqual(yesterdayView.body.todaySummary, { date: today, done: 1, total: 2 });

  const backToToday = await api(`/api/habits?date=${today}`);
  assert.deepEqual(backToToday.body.summary, { done: 1, total: 2 });

  const future = await api(`/api/habits/${first.id}/toggle`, {
    method: 'POST',
    body: { date: addDaysISO(today, 1), done: true },
  });
  assert.equal(future.status, 400);
  assert.equal(future.body.error.code, 'FUTURE_DATE');

  const badDone = await api(`/api/habits/${first.id}/toggle`, {
    method: 'POST',
    body: { date: today, done: 'yes' },
  });
  assert.equal(badDone.status, 400);

  const missing = await api('/api/habits/9999/toggle', {
    method: 'POST',
    body: { date: today, done: true },
  });
  assert.equal(missing.status, 404);
});

test('calendar reports the same marks as the habits tile', async () => {
  const month = today.slice(0, 7);
  const yesterday = addDaysISO(today, -1);
  const response = await api(`/api/calendar?month=${month}`);
  assert.equal(response.status, 200);
  assert.equal(response.body.month, month);
  assert.equal(response.body.totalHabits, 2);

  const byDate = new Map(response.body.days.map((day) => [day.date, day]));
  assert.deepEqual(byDate.get(today), { date: today, done: 1, total: 2 });
  if (yesterday.startsWith(month)) {
    assert.deepEqual(byDate.get(yesterday), { date: yesterday, done: 1, total: 2 });
  }
  const unmarked = response.body.days.find(
    (day) => day.date !== today && day.date !== yesterday,
  );
  if (unmarked) assert.equal(unmarked.done, 0);

  const invalid = await api('/api/calendar?month=2026-13');
  assert.equal(invalid.status, 400);
  assert.equal(invalid.body.error.code, 'INVALID_MONTH');
});

test('entertainment defines repeat rules for tarot and dice', async () => {
  const initial = await api(`/api/entertainment?date=${today}`);
  assert.equal(initial.status, 200);
  assert.equal(initial.body.zodiac.key, 'capricorn');
  assert.ok(initial.body.horoscope.text.length > 20);
  assert.ok(initial.body.setup.text.length > 5);
  assert.equal(initial.body.tarot.card, null);
  assert.equal(initial.body.dice.remaining, 3);
  assert.equal(initial.body.dice.max, 3);
  assert.match(initial.body.disclaimer, /развлекательн/i);

  const firstDraw = await api('/api/entertainment/tarot', { method: 'POST' });
  assert.equal(firstDraw.status, 200);
  assert.ok(firstDraw.body.card.id >= 1);
  assert.equal(firstDraw.body.alreadyDrawn, false);

  const secondDraw = await api('/api/entertainment/tarot', { method: 'POST' });
  assert.equal(secondDraw.status, 200);
  assert.equal(secondDraw.body.card.id, firstDraw.body.card.id);
  assert.equal(secondDraw.body.alreadyDrawn, true);

  const rolls = [];
  for (let index = 0; index < 3; index += 1) {
    const roll = await api('/api/entertainment/dice', { method: 'POST' });
    assert.equal(roll.status, 200);
    assert.ok(roll.body.value >= 1 && roll.body.value <= 6);
    assert.equal(roll.body.remaining, 2 - index);
    rolls.push(roll.body.value);
  }
  const limited = await api('/api/entertainment/dice', { method: 'POST' });
  assert.equal(limited.status, 429);
  assert.equal(limited.body.error.code, 'DICE_LIMIT');

  const after = await api(`/api/entertainment?date=${today}`);
  assert.equal(after.body.tarot.card.id, firstDraw.body.card.id);
  assert.equal(after.body.dice.remaining, 0);
  assert.deepEqual(
    after.body.dice.rolls.map((roll) => roll.value),
    rolls,
  );

  const yesterday = addDaysISO(today, -1);
  const past = await api(`/api/entertainment?date=${yesterday}`);
  assert.equal(past.status, 200);
  assert.equal(past.body.isToday, false);
  // Tarot and dice are tied to the real today, not the historical view.
  assert.equal(past.body.tarot.card.id, firstDraw.body.card.id);
  assert.equal(past.body.dice.remaining, 0);

  const future = await api(
    `/api/entertainment?date=${addDaysISO(today, 1)}`,
  );
  assert.equal(future.status, 400);
  assert.equal(future.body.error.code, 'FUTURE_DATE');
});

test('habit deletion updates the calendar denominator', async () => {
  const list = await api(`/api/habits?date=${today}`);
  const second = list.body.habits[1];
  const removed = await api(`/api/habits/${second.id}`, { method: 'DELETE' });
  assert.equal(removed.status, 200);
  assert.equal(removed.body.removed, true);

  const calendar = await api(`/api/calendar?month=${today.slice(0, 7)}`);
  assert.equal(calendar.body.totalHabits, 1);
  const todayCell = calendar.body.days.find((day) => day.date === today);
  assert.deepEqual(todayCell, { date: today, done: 1, total: 1 });
});

test('full reset clears profile, habits and entertainment state', async () => {
  const refused = await api('/api/reset', { method: 'POST', body: {} });
  assert.equal(refused.status, 400);
  assert.equal(refused.body.error.code, 'CONFIRM_REQUIRED');

  const reset = await api('/api/reset', {
    method: 'POST',
    body: { confirm: 'RESET' },
  });
  assert.equal(reset.status, 200);
  assert.equal(reset.body.ok, true);

  const profile = await api('/api/profile');
  assert.equal(profile.body.profile.birthDate, null);
  assert.deepEqual(profile.body.profile.interests, []);
  assert.equal(profile.body.zodiac, null);

  const habits = await api(`/api/habits?date=${today}`);
  assert.deepEqual(habits.body.habits, []);
  assert.deepEqual(habits.body.summary, { done: 0, total: 0 });

  const calendar = await api(`/api/calendar?month=${today.slice(0, 7)}`);
  const todayCell = calendar.body.days.find((day) => day.date === today);
  assert.deepEqual(todayCell, { date: today, done: 0, total: 0 });

  const entertainment = await api(`/api/entertainment?date=${today}`);
  assert.equal(entertainment.body.zodiac, null);
  assert.equal(entertainment.body.horoscope, null);
  assert.equal(entertainment.body.tarot.card, null);
  assert.equal(entertainment.body.dice.remaining, 3);
});
