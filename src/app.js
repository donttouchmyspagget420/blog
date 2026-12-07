import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';

import {
  clearFeedback,
  createHabit,
  deleteFeedback,
  deleteHabit,
  findHabit,
  getLogsBetween,
  getLogsForMonth,
  getProfile,
  listFeedback,
  listHabits,
  resetAll,
  saveProfile,
  setHabitDone,
  upsertFeedback,
} from './db.js';
import { addDaysISO, ageOn, parseMonthKey, todayISO } from './date.js';
import { INTERESTS } from './interests.js';
import { getZodiac } from './zodiac.js';
import { drawTarot, getEntertainment, rollDice } from './entertainment.js';
import { buildFeed, getAdaptation, resolveArticle } from './news-service.js';
import {
  ApiError,
  parseId,
  validateDateParam,
  validateHabitInput,
  validateProfileInput,
} from './validation.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC_DIR = path.join(ROOT, 'public');
const MAX_HABITS = 20;

function publicProfile() {
  const profile = getProfile();
  const today = todayISO();
  return {
    profile,
    age: profile.birthDate ? ageOn(profile.birthDate, today) : null,
    zodiac: profile.birthDate ? getZodiac(profile.birthDate) : null,
    interests: INTERESTS,
    today,
  };
}

function buildHabitsPayload(date) {
  const today = todayISO();
  const habits = listHabits();
  const start = addDaysISO(date, -29);
  const logs = getLogsBetween(start, date);
  const logSet = new Set(logs.map((log) => `${log.habitId}:${log.date}`));
  const todayLogs = date === today ? logs : getLogsBetween(today, today);
  const todaySet = new Set(todayLogs.map((log) => `${log.habitId}:${log.date}`));

  const result = habits.map((habit) => {
    const history = [];
    for (let offset = -29; offset <= 0; offset += 1) {
      const historyDate = addDaysISO(date, offset);
      history.push({
        date: historyDate,
        done: logSet.has(`${habit.id}:${historyDate}`),
      });
    }
    let streak = 0;
    for (let offset = 0; offset > -30; offset -= 1) {
      const checkDate = addDaysISO(date, offset);
      if (!logSet.has(`${habit.id}:${checkDate}`)) break;
      streak += 1;
    }
    return {
      ...habit,
      done: logSet.has(`${habit.id}:${date}`),
      history,
      streak,
    };
  });

  const done = result.filter((habit) => habit.done).length;
  const todayDone = habits.filter((habit) =>
    todaySet.has(`${habit.id}:${today}`),
  ).length;

  return {
    date,
    today,
    habits: result,
    summary: { done, total: result.length },
    todaySummary: { date: today, done: todayDone, total: habits.length },
  };
}

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', false);

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    if (req.path.startsWith('/api/')) {
      res.setHeader('Cache-Control', 'no-store');
    }
    next();
  });

  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      today: todayISO(),
      node: process.version,
      uptime: Math.round(process.uptime()),
    });
  });

  app.get('/api/profile', (_req, res) => {
    res.json(publicProfile());
  });

  app.put('/api/profile', (req, res) => {
    const previous = getProfile();
    const data = validateProfileInput(req.body);
    const saved = saveProfile(data);
    res.json({
      ...publicProfile(),
      saved,
      changes: {
        birthDate: previous.birthDate !== saved.birthDate,
        interests:
          JSON.stringify(previous.interests) !== JSON.stringify(saved.interests),
      },
      message: 'Профиль сохранён. Подборка новостей пересчитана.',
    });
  });

  app.get('/api/habits', (req, res) => {
    const date = validateDateParam(req.query.date);
    res.json(buildHabitsPayload(date));
  });

  app.post('/api/habits', (req, res) => {
    const active = listHabits();
    if (active.length >= MAX_HABITS) {
      throw new ApiError(
        409,
        'HABIT_LIMIT',
        `Можно вести не больше ${MAX_HABITS} привычек. Удалите одну, чтобы добавить новую.`,
      );
    }

    const data = validateHabitInput(req.body);
    const duplicate = active.some(
      (habit) => habit.name.toLowerCase() === data.name.toLowerCase(),
    );
    if (duplicate) {
      throw new ApiError(409, 'DUPLICATE_HABIT', 'Привычка с таким названием уже есть.', {
        name: 'Привычка с таким названием уже есть.',
      });
    }

    const habit = createHabit(data);
    res.status(201).json({ habit });
  });

  app.delete('/api/habits/:id', (req, res) => {
    const id = parseId(req.params.id);
    if (!findHabit(id)) {
      throw new ApiError(404, 'HABIT_NOT_FOUND', 'Привычка не найдена.');
    }
    deleteHabit(id);
    res.json({ removed: true, id });
  });

  app.post('/api/habits/:id/toggle', (req, res) => {
    const id = parseId(req.params.id);
    const habit = findHabit(id);
    if (!habit) throw new ApiError(404, 'HABIT_NOT_FOUND', 'Привычка не найдена.');
    if (typeof req.body?.done !== 'boolean') {
      throw new ApiError(400, 'VALIDATION_ERROR', 'Поле done должно быть true или false.');
    }
    const date = validateDateParam(req.body?.date);
    setHabitDone(id, date, req.body.done);
    res.json({ habitId: id, date, done: req.body.done });
  });

  app.get('/api/calendar', (req, res) => {
    const parsed = parseMonthKey(req.query.month);
    if (!parsed) {
      throw new ApiError(
        400,
        'INVALID_MONTH',
        'Месяц должен быть в формате ГГГГ-ММ в диапазоне 1900–2100.',
      );
    }
    const { year, month } = parsed;
    const habits = listHabits();
    const logs = getLogsForMonth(`${year}-${String(month).padStart(2, '0')}`);
    const counts = new Map();
    for (const log of logs) counts.set(log.date, (counts.get(log.date) ?? 0) + 1);

    const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const days = [];
    for (let day = 1; day <= daysInMonth; day += 1) {
      const date = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      // The habits tile lists every tracked habit for any selected day, so
      // the calendar uses the same denominator. This keeps "done / total"
      // consistent even when the user marks a day before the habit was
      // created.
      const total = habits.length;
      const done = Math.min(counts.get(date) ?? 0, total);
      days.push({ date, done, total });
    }

    res.json({
      month: `${year}-${String(month).padStart(2, '0')}`,
      days,
      markedDays: days.filter((day) => day.done > 0).length,
      totalHabits: habits.length,
      today: todayISO(),
    });
  });

  app.get('/api/entertainment', (req, res) => {
    const date = validateDateParam(req.query.date);
    res.json({
      ...getEntertainment(date),
      serverToday: todayISO(),
    });
  });

  app.post('/api/entertainment/tarot', (_req, res) => {
    const today = todayISO();
    const result = drawTarot(today);
    res.json({
      ...result,
      date: today,
      rule: 'Одна карта на календарный день. Повторное открытие показывает ту же карту; новая карта появится завтра.',
    });
  });

  app.post('/api/entertainment/dice', (_req, res) => {
    const today = todayISO();
    const result = rollDice(today);
    res.json({
      ...result,
      date: today,
      rule: 'До трёх бросков в календарный день. Счётчик обнулится завтра.',
    });
  });

  app.get('/api/news', async (req, res) => {
    const force = req.query.refresh === '1' || req.query.refresh === 'true';
    const feed = await buildFeed({ force });
    res.json(feed);
  });

  app.get('/api/news/adaptation', async (_req, res) => {
    res.json(await getAdaptation());
  });

  app.post('/api/news/feedback', async (req, res) => {
    const articleId =
      typeof req.body?.articleId === 'string' ? req.body.articleId.trim() : '';
    const vote = Number(req.body?.vote);
    if (!articleId || articleId.length > 80) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'Некорректный идентификатор материала.');
    }
    if (![0, 1, -1].includes(vote)) {
      throw new ApiError(
        400,
        'VALIDATION_ERROR',
        'Оценка должна быть 1 («интересно»), -1 («не интересно») или 0 (сбросить).',
      );
    }

    if (vote === 0) {
      deleteFeedback(articleId);
      const feed = await buildFeed();
      res.json({ feed, removed: true });
      return;
    }

    const article = await resolveArticle(articleId);
    if (!article) {
      throw new ApiError(
        404,
        'ARTICLE_NOT_FOUND',
        'Материал больше не в подборке. Обновите ленту и попробуйте снова.',
      );
    }

    upsertFeedback(article, vote);
    const feed = await buildFeed();
    res.json({ feed });
  });

  app.post('/api/news/feedback/reset', async (_req, res) => {
    const removed = clearFeedback();
    const feed = await buildFeed();
    res.json({ removed, feed });
  });

  app.post('/api/reset', (req, res) => {
    if (req.body?.confirm !== 'RESET') {
      throw new ApiError(
        400,
        'CONFIRM_REQUIRED',
        'Для полного сброса передайте confirm: "RESET".',
      );
    }
    resetAll();
    res.json({ ok: true, profile: publicProfile() });
  });

  app.use('/api', (_req, _res, next) => {
    next(new ApiError(404, 'NOT_FOUND', 'Эндпоинт не найден.'));
  });

  app.use(
    express.static(PUBLIC_DIR, {
      extensions: ['html'],
      maxAge: process.env.NODE_ENV === 'production' ? '1h' : 0,
    }),
  );

  app.use((req, res, next) => {
    if (req.method === 'GET' && req.accepts('html')) {
      res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
      return;
    }
    next();
  });

  // Express error middleware must have four arguments.
  app.use((error, _req, res, _next) => {
    if (error instanceof ApiError) {
      res.status(error.status).json({
        error: {
          code: error.code,
          message: error.message,
          details: error.details ?? null,
        },
      });
      return;
    }
    if (error?.type === 'entity.parse.failed' || error instanceof SyntaxError) {
      res.status(400).json({
        error: { code: 'INVALID_JSON', message: 'Некорректный JSON в запросе.' },
      });
      return;
    }
    console.error('[api] Unhandled error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Внутренняя ошибка сервера. Попробуйте ещё раз.',
      },
    });
  });

  return app;
}

export { MAX_HABITS };
