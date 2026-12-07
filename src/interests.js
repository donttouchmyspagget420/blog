/**
 * One shared catalogue for profile interests, news classification and
 * the adaptation panel. Keep labels short: they double as UI chips.
 */
export const INTERESTS = [
  { key: 'technology', label: 'Технологии', emoji: '💻', hint: 'Гаджеты, ИИ, интернет' },
  { key: 'science', label: 'Наука', emoji: '🔬', hint: 'Исследования и космос' },
  { key: 'business', label: 'Бизнес', emoji: '📈', hint: 'Экономика и рынки' },
  { key: 'politics', label: 'Политика', emoji: '🏛️', hint: 'Власть и решения' },
  { key: 'world', label: 'В мире', emoji: '🌍', hint: 'Главные события' },
  { key: 'culture', label: 'Культура', emoji: '🎭', hint: 'Кино, музыка, книги' },
  { key: 'sports', label: 'Спорт', emoji: '⚽', hint: 'Матчи и спортсмены' },
  { key: 'health', label: 'Здоровье', emoji: '🫀', hint: 'Медицина и привычки' },
  { key: 'gaming', label: 'Игры', emoji: '🎮', hint: 'Видеоигры и киберспорт' },
  { key: 'travel', label: 'Путешествия', emoji: '✈️', hint: 'Маршруты и туризм' },
  { key: 'auto', label: 'Авто', emoji: '🚗', hint: 'Машины и дороги' },
  { key: 'ecology', label: 'Экология', emoji: '🌿', hint: 'Климат и природа' },
];

export const INTEREST_KEYS = new Set(INTERESTS.map((item) => item.key));
export const INTEREST_MAP = new Map(INTERESTS.map((item) => [item.key, item]));

export function getInterest(key) {
  return INTEREST_MAP.get(key) ?? null;
}

export function interestLabel(key) {
  return getInterest(key)?.label ?? key;
}

export function sanitizeInterests(value) {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((key) => typeof key === 'string' && INTEREST_KEYS.has(key)))];
}
