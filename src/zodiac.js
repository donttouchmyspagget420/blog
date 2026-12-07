import { isValidISODate } from './date.js';

/**
 * Western tropical zodiac signs. Boundaries are inclusive and use the
 * calendar date only (no time of birth), which is the usual convention
 * for a light-weight profile feature.
 */
export const ZODIAC_SIGNS = [
  {
    key: 'capricorn',
    label: 'Козерог',
    symbol: '♑',
    element: 'Земля',
    range: '22 декабря — 19 января',
    start: [12, 22],
  },
  {
    key: 'aquarius',
    label: 'Водолей',
    symbol: '♒',
    element: 'Воздух',
    range: '20 января — 18 февраля',
    start: [1, 20],
  },
  {
    key: 'pisces',
    label: 'Рыбы',
    symbol: '♓',
    element: 'Вода',
    range: '19 февраля — 20 марта',
    start: [2, 19],
  },
  {
    key: 'aries',
    label: 'Овен',
    symbol: '♈',
    element: 'Огонь',
    range: '21 марта — 19 апреля',
    start: [3, 21],
  },
  {
    key: 'taurus',
    label: 'Телец',
    symbol: '♉',
    element: 'Земля',
    range: '20 апреля — 20 мая',
    start: [4, 20],
  },
  {
    key: 'gemini',
    label: 'Близнецы',
    symbol: '♊',
    element: 'Воздух',
    range: '21 мая — 20 июня',
    start: [5, 21],
  },
  {
    key: 'cancer',
    label: 'Рак',
    symbol: '♋',
    element: 'Вода',
    range: '21 июня — 22 июля',
    start: [6, 21],
  },
  {
    key: 'leo',
    label: 'Лев',
    symbol: '♌',
    element: 'Огонь',
    range: '23 июля — 22 августа',
    start: [7, 23],
  },
  {
    key: 'virgo',
    label: 'Дева',
    symbol: '♍',
    element: 'Земля',
    range: '23 августа — 22 сентября',
    start: [8, 23],
  },
  {
    key: 'libra',
    label: 'Весы',
    symbol: '♎',
    element: 'Воздух',
    range: '23 сентября — 22 октября',
    start: [9, 23],
  },
  {
    key: 'scorpio',
    label: 'Скорпион',
    symbol: '♏',
    element: 'Вода',
    range: '23 октября — 21 ноября',
    start: [10, 23],
  },
  {
    key: 'sagittarius',
    label: 'Стрелец',
    symbol: '♐',
    element: 'Огонь',
    range: '22 ноября — 21 декабря',
    start: [11, 22],
  },
];

export function getZodiac(birthDate) {
  if (!isValidISODate(birthDate)) return null;
  const [, month, day] = birthDate.split('-').map(Number);
  const value = month * 100 + day;

  // Capricorn wraps around the new year; handle it before walking the
  // remaining boundaries from December back to January.
  if (value >= 1222 || value <= 119) return publicSign(ZODIAC_SIGNS[0]);
  for (let index = ZODIAC_SIGNS.length - 1; index >= 1; index -= 1) {
    const sign = ZODIAC_SIGNS[index];
    const [startMonth, startDay] = sign.start;
    if (value >= startMonth * 100 + startDay) return publicSign(sign);
  }
  return publicSign(ZODIAC_SIGNS[0]);
}

function publicSign(sign) {
  return {
    key: sign.key,
    label: sign.label,
    symbol: sign.symbol,
    element: sign.element,
    range: sign.range,
  };
}

export function getZodiacByKey(key) {
  const sign = ZODIAC_SIGNS.find((item) => item.key === key);
  return sign ? publicSign(sign) : null;
}
