import { randomInt } from 'node:crypto';
import { todayISO } from './date.js';
import {
  getDiceRolls,
  getTarotDraw,
  insertDiceRoll,
  insertTarotDraw,
  getProfile,
} from './db.js';
import { getZodiac } from './zodiac.js';
import { ApiError } from './validation.js';
import {
  TAROT_DECK,
  publicTarotCard,
  DICE_MAX_ROLLS,
} from './tarot.js';

const OPENERS = [
  'День располагает к спокойному началу: не всё нужно решать в первую минуту.',
  'Сегодня полезно сначала собрать факты, а потом делать выводы.',
  'Хороший день, чтобы вернуть внимание к одной простой задаче.',
  'Ритм дня может казаться неровным, но у вас есть право выбрать свой темп.',
  'Сегодня выигрывают не громкие жесты, а последовательные маленькие шаги.',
  'Есть смысл освободить в расписании немного воздуха для неожиданного.',
  'День подходит для разговора, который вы давно откладывали.',
  'Внимание к деталям сегодня принесёт больше, чем стремление успеть всё.',
  'Хороший момент, чтобы заметить, что уже работает, и не чинить это.',
  'Сегодня можно позволить себе сначала любопытство, а потом план.',
  'День напоминает: границы — это не стены, а способ сохранить силы.',
  'Небольшая смена маршрута поможет увидеть привычное под другим углом.',
];

const FOCUS = [
  'Главный фокус — завершить одно начатое дело, а не открывать три новых.',
  'В центре внимания окажутся отношения с теми, кому вы доверяете.',
  'Полезно проверить договорённости и не полагаться на догадки.',
  'Энергия лучше расходуется в задачах, где виден конкретный результат.',
  'Стоит выделить время на обучение или разбор накопившихся заметок.',
  'Хорошая точка для порядка: в вещах, файлах или ближайших планах.',
  'День просит баланса между «надо» и «хочу».',
  'Ваша сильная сторона сегодня — умение задать точный вопрос.',
  'Фокус смещается к заботе о теле: сон, вода и паузы важнее рывков.',
  'Можно вернуться к идее, которую вы отложили из-за сомнений.',
  'Полезно сказать вслух то, что раньше оставалось недосказанным.',
  'Лучшие решения придут не в спешке, а на прогулке или в тишине.',
];

const ADVICE = [
  'Оставьте себе десять минут на то, чтобы просто выдохнуть.',
  'Не сравнивайте свой темп с чужим — сравнивайте с вчерашним собой.',
  'Если сомневаетесь, выберите вариант, который легче объяснить.',
  'Один честный разговор сэкономит несколько дней догадок.',
  'Сначала сделайте маленький шаг, и ясность появится по дороге.',
  'Не забывайте хвалить себя за то, что уже получается.',
  'Сегодня лучше закончить раньше, чем довести до идеала.',
  'Проверьте, не отвечаете ли вы на вопрос, который вам не задавали.',
  'Разрешите себе попросить помощь — это тоже навык.',
  'Запишите мысль, которая кажется важной: к ней захочется вернуться.',
  'Сделайте паузу перед реакцией, особенно если она кажется очевидной.',
  'Выберите один источник вдохновения и не открывайте ещё десять.',
];

const SETUPS = [
  'Сегодня выбираю глубину, а не скорость.',
  'Я могу двигаться маленькими шагами и всё равно приближаться.',
  'Сначала слушаю, потом отвечаю.',
  'Один важный разговор лучше десяти отложенных.',
  'Моё внимание — ресурс, и я решаю, куда его направить.',
  'Я не обязан быть продуктивным каждую минуту.',
  'Сегодня я замечаю хорошее, а не только незавершённое.',
  'Забота о себе — часть работы, а не награда за неё.',
  'Я могу выбрать достаточно хорошее решение.',
  'Сначала одна задача. Потом следующая.',
  'Сегодня я оставляю место для любопытства.',
  'Я умею просить помощь и принимать её.',
  'Не всё, что срочно, действительно важно.',
  'Мой темп имеет право быть моим.',
  'Сегодня я говорю «нет» тому, что забирает силы без причины.',
  'Я возвращаюсь к начатому, а не начинаю заново.',
  'Внимание к деталям не требует забыть о большой картине.',
  'Сегодня я выбираю ясность вместо догадок.',
  'Я могу изменить план, не считая это поражением.',
  'Один спокойный вдох — уже начало.',
  'Сегодня я делаю то, что смогу повторить завтра.',
  'Я замечаю прогресс, даже если он небольшой.',
  'Мне не нужно знать всё, чтобы сделать первый шаг.',
  'Сегодня я берегу своё утро.',
  'Я выбираю вопросы, которые открывают, а не закрывают.',
  'Порядок начинается с одного убранного места.',
  'Сегодня я разрешаю себе не быть идеальным.',
  'Я могу быть занятым и при этом не торопиться.',
];

const SETUP_TAGS = [
  'фокус дня',
  'мягкое напоминание',
  'ритм',
  'намерение',
  'внутренняя опора',
  'маленький шаг',
  'граница',
  'любопытство',
];

const LUCKY_COLORS = [
  'терракота',
  'тёмно-зелёный',
  'тёплый песок',
  'лаванда',
  'графит',
  'небесный',
  'оливковый',
  'медный',
  'кремовый',
  'винный',
  'мятный',
  'солнечный жёлтый',
];

const SIGN_FLAVOR = {
  capricorn: 'Земная практичность помогает отделить важное от шумного.',
  aquarius: 'Воздушная любознательность подсказывает нестандартный угол зрения.',
  pisces: 'Водная чувствительность делает заметными тихие сигналы.',
  aries: 'Огненная прямота помогает быстро перейти от мысли к действию.',
  taurus: 'Земная устойчивость напоминает о ценности простых ритуалов.',
  gemini: 'Воздушная подвижность приносит удачные формулировки и новые связи.',
  cancer: 'Водная интуиция помогает бережно отнестись к себе и близким.',
  leo: 'Огненная выразительность делает день хорошим для честного «я хочу».',
  virgo: 'Земное внимание к деталям помогает навести порядок без лишнего давления.',
  libra: 'Воздушное чувство баланса подсказывает, где стоит договориться.',
  scorpio: 'Водная глубина помогает увидеть суть, а не только поверхность.',
  sagittarius: 'Огненный азарт зовёт расширить горизонт хотя бы на один шаг.',
};

const ELEMENTS = {
  capricorn: 'Земля',
  aquarius: 'Воздух',
  pisces: 'Вода',
  aries: 'Огонь',
  taurus: 'Земля',
  gemini: 'Воздух',
  cancer: 'Вода',
  leo: 'Огонь',
  virgo: 'Земля',
  libra: 'Воздух',
  scorpio: 'Вода',
  sagittarius: 'Огонь',
};

function hashString(value) {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

function pick(list, seed, offset = 0) {
  return list[(seed + offset) % list.length];
}

export function getDailyContent(date, zodiac) {
  const seed = hashString(`${date}:${zodiac?.key ?? 'no-sign'}`);
  const setupSeed = hashString(`setup:${date}:${zodiac?.key ?? 'no-sign'}`);
  const setupText = pick(SETUPS, setupSeed);
  const setupTag = pick(SETUP_TAGS, setupSeed, 3);
  const color = pick(LUCKY_COLORS, seed, 5);
  const number = (seed % 9) + 1;

  return {
    setup: {
      text: setupText,
      tag: setupTag,
    },
    horoscope: zodiac
      ? {
          text: `${pick(OPENERS, seed)} ${pick(FOCUS, seed, 4)} ${pick(ADVICE, seed, 8)}`,
          flavor: SIGN_FLAVOR[zodiac.key] ?? '',
          lucky: { color, number },
          energy: 2 + (seed % 4),
          element: ELEMENTS[zodiac.key] ?? zodiac.element,
        }
      : null,
  };
}

export function getTarotForToday(today = todayISO()) {
  const draw = getTarotDraw(today);
  if (!draw) return null;
  const card = TAROT_DECK.find((item) => item.id === draw.cardId);
  if (!card) return null;
  return {
    card: publicTarotCard(card, draw.reversed),
    drawnAt: draw.createdAt,
  };
}

export function drawTarot(today = todayISO()) {
  const existing = getTarotForToday(today);
  if (existing) return { ...existing, alreadyDrawn: true };

  const card = TAROT_DECK[randomInt(0, TAROT_DECK.length)];
  const reversed = randomInt(0, 2) === 1;
  const draw = insertTarotDraw(today, card.id, reversed);
  return {
    card: publicTarotCard(card, draw?.reversed ?? reversed),
    drawnAt: draw?.createdAt ?? new Date().toISOString(),
    alreadyDrawn: false,
  };
}

export function getDiceState(today = todayISO()) {
  const rolls = getDiceRolls(today);
  return {
    rolls,
    remaining: Math.max(0, DICE_MAX_ROLLS - rolls.length),
    max: DICE_MAX_ROLLS,
  };
}

export function rollDice(today = todayISO()) {
  const state = getDiceState(today);
  if (state.remaining <= 0) {
    throw new ApiError(
      429,
      'DICE_LIMIT',
      'На сегодня все три броска уже использованы. Новая попытка будет доступна завтра.',
      state,
    );
  }
  const value = randomInt(1, 7);
  const roll = insertDiceRoll(today, value);
  const rolls = [...state.rolls, { value: roll.value, createdAt: roll.createdAt }];
  return {
    value: roll.value,
    createdAt: roll.createdAt,
    rolls,
    remaining: Math.max(0, DICE_MAX_ROLLS - rolls.length),
    max: DICE_MAX_ROLLS,
  };
}

export function getEntertainment(date, today = todayISO()) {
  const profile = getProfile();
  const zodiac = getZodiac(profile.birthDate);
  const content = getDailyContent(date, zodiac);
  const tarot = getTarotForToday(today);
  const dice = getDiceState(today);

  return {
    selectedDate: date,
    today,
    isToday: date === today,
    zodiac,
    setup: content.setup,
    horoscope: content.horoscope,
    tarot: {
      ...(tarot ?? { card: null, drawnAt: null }),
      available: true,
      rule:
        'Одна карта на календарный день. Повторное открытие показывает ту же карту; новая карта появится завтра.',
    },
    dice: {
      ...dice,
      rule: 'До трёх бросков в календарный день. Счётчик обнулится завтра.',
    },
    disclaimer:
      'Гороскоп, установка дня, карта Таро и кубик — развлекательный контент. Это не прогноз, не медицинская и не финансовая рекомендация.',
  };
}
