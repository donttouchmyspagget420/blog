import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const configuredPath = process.env.DB_PATH ?? path.join(ROOT, 'data', 'calendar.db');
const dbPath = configuredPath === ':memory:' ? configuredPath : path.resolve(configuredPath);

if (dbPath !== ':memory:') {
  mkdirSync(path.dirname(dbPath), { recursive: true });
}

export const db = new DatabaseSync(dbPath);
db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA busy_timeout = 5000;');
if (dbPath !== ':memory:') db.exec('PRAGMA journal_mode = WAL;');

db.exec(`
  CREATE TABLE IF NOT EXISTS profile (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    display_name TEXT NOT NULL DEFAULT '',
    birth_date TEXT,
    interests TEXT NOT NULL DEFAULT '[]',
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS habits (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    color TEXT NOT NULL DEFAULT '#e45431',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS habit_logs (
    habit_id INTEGER NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
    date TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (habit_id, date)
  );

  CREATE INDEX IF NOT EXISTS idx_habit_logs_date ON habit_logs(date);

  CREATE TABLE IF NOT EXISTS news_feedback (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    article_id TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    link TEXT,
    source TEXT NOT NULL,
    source_key TEXT NOT NULL,
    topics TEXT NOT NULL,
    vote INTEGER NOT NULL CHECK (vote IN (-1, 1)),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS tarot_draws (
    date TEXT PRIMARY KEY,
    card_id INTEGER NOT NULL,
    reversed INTEGER NOT NULL DEFAULT 0 CHECK (reversed IN (0, 1)),
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS dice_rolls (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT NOT NULL,
    value INTEGER NOT NULL CHECK (value BETWEEN 1 AND 6),
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_dice_rolls_date ON dice_rolls(date);
`);

const nowISO = () => new Date().toISOString();

export function ensureProfile() {
  db.prepare(
    `INSERT OR IGNORE INTO profile (id, display_name, birth_date, interests, updated_at)
     VALUES (1, '', NULL, '[]', ?)`,
  ).run(nowISO());
}

export function getProfileRow() {
  ensureProfile();
  return db.prepare('SELECT * FROM profile WHERE id = 1').get();
}

export function getProfile() {
  const row = getProfileRow();
  let interests = [];
  try {
    const parsed = JSON.parse(row.interests);
    if (Array.isArray(parsed)) interests = parsed;
  } catch {
    interests = [];
  }
  return {
    displayName: row.display_name ?? '',
    birthDate: row.birth_date ?? null,
    interests,
    updatedAt: row.updated_at,
  };
}

export function saveProfile({ displayName, birthDate, interests }) {
  ensureProfile();
  db.prepare(
    `UPDATE profile
     SET display_name = ?, birth_date = ?, interests = ?, updated_at = ?
     WHERE id = 1`,
  ).run(displayName, birthDate, JSON.stringify(interests), nowISO());
  return getProfile();
}

export function listHabits() {
  return db
    .prepare('SELECT * FROM habits ORDER BY created_at ASC, id ASC')
    .all()
    .map((row) => ({
      id: Number(row.id),
      name: row.name,
      color: row.color,
      createdAt: row.created_at,
    }));
}

export function findHabit(id) {
  const row = db.prepare('SELECT * FROM habits WHERE id = ?').get(id);
  return row
    ? {
        id: Number(row.id),
        name: row.name,
        color: row.color,
        createdAt: row.created_at,
      }
    : null;
}

export function createHabit({ name, color }) {
  const createdAt = nowISO();
  const result = db
    .prepare('INSERT INTO habits (name, color, created_at) VALUES (?, ?, ?)')
    .run(name, color, createdAt);
  return {
    id: Number(result.lastInsertRowid),
    name,
    color,
    createdAt,
  };
}

export function deleteHabit(id) {
  const result = db.prepare('DELETE FROM habits WHERE id = ?').run(id);
  return Number(result.changes) > 0;
}

export function setHabitDone(habitId, date, done) {
  if (done) {
    db.prepare(
      'INSERT OR IGNORE INTO habit_logs (habit_id, date, created_at) VALUES (?, ?, ?)',
    ).run(habitId, date, nowISO());
  } else {
    db.prepare('DELETE FROM habit_logs WHERE habit_id = ? AND date = ?').run(habitId, date);
  }
}

export function getLogsBetween(startDate, endDate) {
  return db
    .prepare(
      `SELECT habit_id, date FROM habit_logs
       WHERE date BETWEEN ? AND ?
       ORDER BY date ASC`,
    )
    .all(startDate, endDate)
    .map((row) => ({ habitId: Number(row.habit_id), date: row.date }));
}

export function getLogsForMonth(month) {
  return db
    .prepare(
      `SELECT habit_id, date FROM habit_logs
       WHERE date LIKE ?
       ORDER BY date ASC`,
    )
    .all(`${month}-%`)
    .map((row) => ({ habitId: Number(row.habit_id), date: row.date }));
}

export function listFeedback() {
  return db
    .prepare('SELECT * FROM news_feedback ORDER BY updated_at DESC')
    .all()
    .map((row) => {
      let topics = [];
      try {
        const parsed = JSON.parse(row.topics);
        if (Array.isArray(parsed)) topics = parsed;
      } catch {
        topics = [];
      }
      return {
        id: Number(row.id),
        articleId: row.article_id,
        title: row.title,
        link: row.link,
        source: row.source,
        sourceKey: row.source_key,
        topics,
        vote: Number(row.vote),
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      };
    });
}

export function upsertFeedback(article, vote) {
  const timestamp = nowISO();
  db.prepare(
    `INSERT INTO news_feedback
       (article_id, title, link, source, source_key, topics, vote, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(article_id) DO UPDATE SET
       title = excluded.title,
       link = excluded.link,
       source = excluded.source,
       source_key = excluded.source_key,
       topics = excluded.topics,
       vote = excluded.vote,
       updated_at = excluded.updated_at`,
  ).run(
    article.id,
    article.title,
    article.link ?? null,
    article.source,
    article.sourceKey,
    JSON.stringify(article.topics ?? []),
    vote,
    timestamp,
    timestamp,
  );
}

export function deleteFeedback(articleId) {
  const result = db.prepare('DELETE FROM news_feedback WHERE article_id = ?').run(articleId);
  return Number(result.changes) > 0;
}

export function clearFeedback() {
  const result = db.prepare('DELETE FROM news_feedback').run();
  return Number(result.changes);
}

export function getTarotDraw(date) {
  const row = db.prepare('SELECT * FROM tarot_draws WHERE date = ?').get(date);
  return row
    ? {
        date: row.date,
        cardId: Number(row.card_id),
        reversed: Boolean(row.reversed),
        createdAt: row.created_at,
      }
    : null;
}

export function insertTarotDraw(date, cardId, reversed) {
  db.prepare(
    `INSERT OR IGNORE INTO tarot_draws (date, card_id, reversed, created_at)
     VALUES (?, ?, ?, ?)`,
  ).run(date, cardId, reversed ? 1 : 0, nowISO());
  return getTarotDraw(date);
}

export function getDiceRolls(date) {
  return db
    .prepare('SELECT value, created_at FROM dice_rolls WHERE date = ? ORDER BY id ASC')
    .all(date)
    .map((row) => ({ value: Number(row.value), createdAt: row.created_at }));
}

export function insertDiceRoll(date, value) {
  const createdAt = nowISO();
  const result = db
    .prepare('INSERT INTO dice_rolls (date, value, created_at) VALUES (?, ?, ?)')
    .run(date, value, createdAt);
  return { id: Number(result.lastInsertRowid), value, createdAt };
}

export function resetAll() {
  db.exec(`
    DELETE FROM habit_logs;
    DELETE FROM habits;
    DELETE FROM news_feedback;
    DELETE FROM tarot_draws;
    DELETE FROM dice_rolls;
    DELETE FROM profile;
    DELETE FROM sqlite_sequence WHERE name IN ('habits', 'news_feedback', 'dice_rolls');
  `);
  ensureProfile();
}

export function closeDb() {
  db.close();
}

export { dbPath };
