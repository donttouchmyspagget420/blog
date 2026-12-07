import { INTEREST_KEYS } from './interests.js';

/**
 * A deliberately small keyword classifier. RSS feeds do not provide
 * reliable topical labels, and a heavy NLP dependency would be
 * disproportionate for this project. Each match adds one point; a hit in
 * the title is worth two. The two highest-scoring topics are kept so the
 * UI can explain why an article was ranked.
 */
const RULES = {
  technology: [
    'технолог', 'техник', 'нейросет', 'нейрон', 'искусственн', 'робот', 'смартфон',
    'гаджет', 'компьютер', 'ноутбук', 'процессор', 'полупровод', 'чип', 'микроэлектрон',
    'андроид', 'android', 'iphone', 'apple', 'google', 'microsoft', 'openai', 'chatgpt',
    'интернет', 'софт', 'приложени', 'кибербезопасн', 'хакер', 'квантов',
    'artificial intelligence', 'smartphone', 'software', 'cybersecurity', 'chip', 'robot',
    'quantum', 'tech giant', 'silicon valley', 'algorithm',
  ],
  science: [
    'наук', 'учен', 'учён', 'исследован', 'открыти', 'космос', 'космич', 'марс', 'луна',
    'телескоп', 'физик', 'биолог', 'генетик', 'археолог', 'эксперимент', 'теори',
    'динозавр', 'экзопланет', 'nasa', 'spacex', 'study', 'scientists', 'research',
    'discovery', 'space', 'mars', 'telescope', 'physics', 'biology', 'genome',
  ],
  business: [
    'бизнес', 'экономик', 'финанс', 'рубл', 'доллар', 'евро', 'бирж', 'акци', 'банк',
    'инфляц', 'налог', 'рынок', 'инвестиц', 'компани', 'корпорац', 'прибыл', 'убыт',
    'бюджет', 'тариф', 'предпринимател', 'стартап', 'ipo', 'market', 'economy',
    'inflation', 'stocks', 'shares', 'business', 'investment', 'tariff', 'trade',
  ],
  politics: [
    'политик', 'власт', 'президент', 'правительств', 'парламент', 'выбор', 'закон',
    'министр', 'кремл', 'госдум', 'санкц', 'дипломат', 'саммит', 'оппозиц', 'мэр',
    'губернатор', 'депутат', 'election', 'president', 'government', 'parliament',
    'minister', 'sanctions', 'diplomat', 'summit', 'policy',
  ],
  world: [
    'в мире', 'миров', 'страны', 'сша', 'европ', 'китай', 'украин', 'конфликт', 'война',
    'военн', 'теракт', 'катастроф', 'землетряс', 'потоп', 'оон', 'нато', 'ближн',
    'израил', 'палестин', 'африк', 'латинск', 'спецоперац', 'боевик', 'всу', 'обстрел',
    'фронт', 'мобилизац', 'арми', 'пленн', 'world', 'global', 'europe', 'china',
    'ukraine', 'conflict', 'war', 'earthquake', 'flood', 'united nations', 'nato',
    'israel', 'gaza', 'africa', 'international',
  ],
  culture: [
    'культур', 'фильм', 'кино', 'музык', 'книг', 'театр', 'выставк', 'артист', 'сериал',
    'фестивал', 'художник', 'литератур', 'писател', 'альбом', 'концерт',
    'музей', 'оперн', 'оперет', 'балет', 'netflix', 'oscar', 'film', 'movie', 'music', 'book',
    'theatre', 'theater', 'festival', 'artist', 'album', 'series', 'museum',
  ],
  sports: [
    'спорт', 'футбол', 'хокке', 'олимп', 'теннис', 'баскетбол', 'чемпионат', 'матч',
    'клуб', 'игрок', 'тренер', 'бокс', 'фигурн', 'лыж', 'биатлон', 'ufc', 'nba', 'nhl',
    'формул', 'плей-офф', 'сборная', 'football', 'soccer', 'hockey', 'tennis',
    'basketball', 'championship', 'match', 'coach', 'olympic', 'league',
  ],
  health: [
    'здоров', 'медиц', 'врач', 'вакцин', 'болезн', 'вирус', 'лекарств', 'больниц',
    'психолог', 'сон', 'питани', 'фитнес', 'диет', 'сердц', 'аллерг', 'эпидем',
    'мозг', 'health', 'medical', 'doctor', 'vaccine', 'disease', 'virus', 'medicine',
    'hospital', 'mental', 'nutrition', 'sleep',
  ],
  gaming: [
    'видеоигр', 'компьютерн игр', 'гейм', 'киберспорт', 'playstation', 'xbox',
    'nintendo', 'steam', 'консол', 'геймплей', 'game pass', 'video game', 'gaming',
    'esports', 'console', 'gameplay',
  ],
  travel: [
    'путешеств', 'туризм', 'турист', 'отел', 'авиабилет', 'курорт', 'виза', 'рейс',
    'отпуск', 'круиз', 'аэропорт', 'путевк', 'travel', 'tourism', 'tourist', 'hotel',
    'flight', 'resort', 'visa', 'vacation', 'cruise',
  ],
  auto: [
    'автомобил', 'автосалон', 'электромобил', 'водител', 'дорожн', 'дтп', 'бензин',
    'двигател', 'tesla', 'автобус', 'шины', 'гибрид', 'car', 'vehicle', 'electric car',
    'driver', 'road', 'traffic', 'automaker',
  ],
  ecology: [
    'эколог', 'климат', 'природ', 'выброс', 'загрязн', 'заповедн', 'животн', 'вымира',
    'погод', 'ураган', 'наводнен', 'лесн', 'пожар', 'озон', 'переработ', 'пластик',
    'глобальн потепл', 'climate', 'ecology', 'environment', 'emissions', 'pollution',
    'wildlife', 'extinction', 'weather', 'hurricane', 'wildfire', 'recycling',
  ],
};

const SOURCE_DEFAULT_TOPIC = {
  lenta: 'world',
  ria: 'world',
  tass: 'world',
  habr: 'technology',
  '3dnews': 'technology',
  'nplus1': 'science',
  championat: 'sports',
  colta: 'culture',
  bbc: 'world',
};

const WORD_START = '(?<![\\p{L}\\p{N}])';
const WORD_END = '(?![\\p{L}\\p{N}])';
const KEYWORD_PATTERNS = new Map();

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Stems such as «технолог» or «наук» are meant as prefixes, but matching
 * them anywhere inside a word produced false positives: «опер» inside
 * «спецоперация», «war» inside «software». So a stem must start a word.
 * Short Latin words additionally need a word end (allowing a plural «s»),
 * otherwise «car» would match «career».
 */
function matchesKeyword(text, keyword) {
  let pattern = KEYWORD_PATTERNS.get(keyword);
  if (!pattern) {
    const latin = /^[a-z0-9 .-]+$/.test(keyword);
    const shortLatin = latin && keyword.replace(/[^a-z0-9]/g, '').length <= 4;
    const suffix = shortLatin ? `s?${WORD_END}` : '';
    pattern = new RegExp(`${WORD_START}${escapeRegExp(keyword)}${suffix}`, 'u');
    KEYWORD_PATTERNS.set(keyword, pattern);
  }
  return pattern.test(text);
}

export function classifyTopics({ title = '', description = '', sourceKey = '', categories = [] } = {}) {
  const titleText = String(title).toLowerCase();
  const categoryText = Array.isArray(categories)
    ? categories.map((item) => String(item).toLowerCase()).join(' ')
    : String(categories ?? '').toLowerCase();
  const bodyText = `${String(description).toLowerCase()} ${categoryText}`;
  const fullText = `${titleText} ${bodyText}`;
  const scores = new Map();

  for (const [topic, keywords] of Object.entries(RULES)) {
    let score = 0;
    for (const keyword of keywords) {
      if (!matchesKeyword(fullText, keyword)) continue;
      score += matchesKeyword(titleText, keyword) ? 2 : 1;
    }
    if (score > 0) scores.set(topic, score);
  }

  const ranked = [...scores.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([topic]) => topic)
    .filter((topic) => INTEREST_KEYS.has(topic));

  if (ranked.length > 0) return ranked.slice(0, 2);

  const fallback = SOURCE_DEFAULT_TOPIC[sourceKey] ?? 'world';
  return INTEREST_KEYS.has(fallback) ? [fallback] : ['world'];
}

export { SOURCE_DEFAULT_TOPIC };
