const MONTHS_NOMINATIVE = [
  'январь', 'февраль', 'март', 'апрель', 'май', 'июнь',
  'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь',
];

const MONTHS_GENITIVE = [
  'января', 'февраля', 'марта', 'апреля', 'мая', 'июня',
  'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря',
];

const WEEKDAYS_SHORT = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
const WEEKDAYS_LONG = [
  'воскресенье', 'понедельник', 'вторник', 'среда',
  'четверг', 'пятница', 'суббота',
];

export function todayISO(now = new Date()) {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseISODate(iso) {
  if (typeof iso !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [year, month, day] = iso.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }
  return date;
}

export function isValidISODate(iso) {
  return Boolean(parseISODate(iso));
}

export function addDays(iso, days) {
  const date = parseISODate(iso);
  if (!date) return iso;
  date.setDate(date.getDate() + days);
  return todayISO(date);
}

export function compareISO(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function formatDateLong(iso) {
  const date = parseISODate(iso);
  if (!date) return '—';
  return `${date.getDate()} ${MONTHS_GENITIVE[date.getMonth()]} ${date.getFullYear()}`;
}

export function formatDateWithWeekday(iso, { shortWeekday = true } = {}) {
  const date = parseISODate(iso);
  if (!date) return '—';
  const weekday = shortWeekday
    ? WEEKDAYS_SHORT[date.getDay()]
    : WEEKDAYS_LONG[date.getDay()];
  const normalized = shortWeekday
    ? weekday.charAt(0).toUpperCase() + weekday.slice(1)
    : weekday;
  return `${normalized}, ${date.getDate()} ${MONTHS_GENITIVE[date.getMonth()]}`;
}

export function formatDateFull(iso) {
  const date = parseISODate(iso);
  if (!date) return '—';
  return `${WEEKDAYS_LONG[date.getDay()]}, ${date.getDate()} ${MONTHS_GENITIVE[date.getMonth()]} ${date.getFullYear()}`;
}

export function formatDateShort(iso) {
  const date = parseISODate(iso);
  if (!date) return '—';
  return `${date.getDate()} ${MONTHS_GENITIVE[date.getMonth()]}`;
}

export function formatMonth(year, monthIndex0) {
  return `${MONTHS_NOMINATIVE[monthIndex0]} ${year}`;
}

export function formatTime(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

export function relativeTime(iso, now = Date.now()) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const minutes = Math.round((now - date.getTime()) / 60_000);
  if (minutes < 1) return 'только что';
  if (minutes < 60) return `${minutes} мин назад`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} ч назад`;
  const days = Math.round(hours / 24);
  if (days === 1) return 'вчера';
  if (days < 7) return `${days} дн. назад`;
  return formatDateShort(iso);
}

export function pluralize(count, one, few, many) {
  const value = Math.abs(count) % 100;
  const tail = value % 10;
  if (value > 10 && value < 20) return many;
  if (tail > 1 && tail < 5) return few;
  if (tail === 1) return one;
  return many;
}

export function ageOn(birthDate, onDate = todayISO()) {
  const birth = parseISODate(birthDate);
  const on = parseISODate(onDate);
  if (!birth || !on) return null;
  let age = on.getFullYear() - birth.getFullYear();
  const beforeBirthday =
    on.getMonth() < birth.getMonth() ||
    (on.getMonth() === birth.getMonth() && on.getDate() < birth.getDate());
  if (beforeBirthday) age -= 1;
  return age < 0 ? null : age;
}

/**
 * Client-side mirror of src/zodiac.js, used only for the live preview in
 * the settings form. The server remains the source of truth.
 */
const ZODIAC = [
  { key: 'capricorn', label: 'Козерог', start: 1222 },
  { key: 'aquarius', label: 'Водолей', start: 120 },
  { key: 'pisces', label: 'Рыбы', start: 219 },
  { key: 'aries', label: 'Овен', start: 321 },
  { key: 'taurus', label: 'Телец', start: 420 },
  { key: 'gemini', label: 'Близнецы', start: 521 },
  { key: 'cancer', label: 'Рак', start: 621 },
  { key: 'leo', label: 'Лев', start: 723 },
  { key: 'virgo', label: 'Дева', start: 823 },
  { key: 'libra', label: 'Весы', start: 923 },
  { key: 'scorpio', label: 'Скорпион', start: 1023 },
  { key: 'sagittarius', label: 'Стрелец', start: 1122 },
];

export function zodiacFor(birthDate) {
  const date = parseISODate(birthDate);
  if (!date) return null;
  const value = (date.getMonth() + 1) * 100 + date.getDate();
  if (value >= 1222 || value <= 119) return ZODIAC[0];
  for (let index = ZODIAC.length - 1; index >= 1; index -= 1) {
    if (value >= ZODIAC[index].start) return ZODIAC[index];
  }
  return ZODIAC[0];
}

export function greetingFor(date = new Date()) {
  const hour = date.getHours();
  if (hour < 5) return 'Доброй ночи';
  if (hour < 12) return 'Доброе утро';
  if (hour < 18) return 'Добрый день';
  return 'Добрый вечер';
}

export function initials(name) {
  const clean = String(name ?? '').trim();
  if (!clean) return 'О';
  return clean.charAt(0).toUpperCase();
}

export function monthCursorFor(iso) {
  const date = parseISODate(iso);
  if (!date) {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() + 1 };
  }
  return { year: date.getFullYear(), month: date.getMonth() + 1 };
}

export function lastDayOfMonth(year, month) {
  return new Date(year, month, 0).getDate();
}

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}
