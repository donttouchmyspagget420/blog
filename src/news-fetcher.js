import { createHash } from 'node:crypto';
import { XMLParser } from 'fast-xml-parser';
import { NEWS_SOURCES } from './news-sources.js';
import { classifyTopics } from './topics.js';

const CACHE_TTL_MS = Number(process.env.NEWS_CACHE_TTL_MS ?? 10 * 60 * 1000);
const FETCH_TIMEOUT_MS = Number(process.env.NEWS_FETCH_TIMEOUT_MS ?? 8_000);
const ITEMS_PER_SOURCE = Number(process.env.NEWS_ITEMS_PER_SOURCE ?? 24);
const MAX_ARTICLES = Number(process.env.NEWS_MAX_ARTICLES ?? 160);

const parser = new XMLParser({
  ignoreAttributes: true,
  trimValues: true,
  parseTagValue: false,
  cdataPropName: '#cdata',
});

let cache = null;
let pendingFetch = null;

const HTML_ENTITIES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  laquo: '«',
  raquo: '»',
  ldquo: '“',
  rdquo: '”',
  lsquo: '‘',
  rsquo: '’',
  mdash: '—',
  ndash: '–',
  hellip: '…',
  copy: '©',
  reg: '®',
  deg: '°',
  euro: '€',
  pound: '£',
  times: '×',
};

function decodeEntities(value) {
  return String(value).replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (match, entity) => {
    if (entity[0] === '#') {
      const hex = entity[1]?.toLowerCase() === 'x';
      const code = Number.parseInt(entity.slice(hex ? 2 : 1), hex ? 16 : 10);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : match;
    }
    return HTML_ENTITIES[entity.toLowerCase()] ?? match;
  });
}

function textOf(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  if (Array.isArray(value)) return value.map(textOf).filter(Boolean).join(' ');
  if (typeof value === 'object') {
    if ('#cdata' in value) return textOf(value['#cdata']);
    if ('#text' in value) return textOf(value['#text']);
  }
  return '';
}

function plainText(value, maxLength = 260) {
  const text = decodeEntities(textOf(value))
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (text.length <= maxLength) return text;
  const shortened = text.slice(0, maxLength);
  const lastSpace = shortened.lastIndexOf(' ');
  return `${shortened.slice(0, lastSpace > maxLength * 0.6 ? lastSpace : maxLength).trim()}…`;
}

function normalizeUrl(value) {
  const raw = textOf(value).trim();
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    url.hash = '';
    for (const key of [...url.searchParams.keys()]) {
      if (/^(utm_|at_|fbclid|gclid|yclid)/i.test(key)) url.searchParams.delete(key);
    }
    return url.toString();
  } catch {
    return null;
  }
}

function articleId(link, title, sourceKey) {
  const stable = link || `${sourceKey}:${title}`;
  return createHash('sha1').update(stable).digest('hex').slice(0, 16);
}

function parseDate(value, fallback = new Date()) {
  const parsed = new Date(textOf(value));
  return Number.isNaN(parsed.getTime()) ? fallback : parsed;
}

function asArray(value) {
  if (value === undefined || value === null || value === '') return [];
  return Array.isArray(value) ? value : [value];
}

function extractCategories(item) {
  return asArray(item?.category)
    .map((category) => plainText(category, 80))
    .filter(Boolean);
}

function parseFeed(xml, source) {
  const document = parser.parse(xml);
  const channel = document?.rss?.channel ?? document?.feed;
  if (!channel) throw new Error('RSS не содержит канал');

  const items = asArray(channel.item);
  const articles = [];
  const now = new Date();

  for (const item of items) {
    const title = plainText(item?.title, 220);
    if (!title) continue;
    const link = normalizeUrl(item?.link ?? item?.guid);
    const publishedAt = parseDate(item?.pubDate ?? item?.['dc:date'] ?? item?.updated, now);
    const rawDescription =
      item?.description ?? item?.['content:encoded'] ?? item?.summary ?? item?.content ?? '';
    const description = plainText(rawDescription, 280);
    const categories = extractCategories(item);
    const summary = description && description !== title ? description : '';
    const topics = classifyTopics({
      title,
      description: summary,
      categories,
      sourceKey: source.key,
    });

    articles.push({
      id: articleId(link, title, source.key),
      title,
      link,
      sourceKey: source.key,
      source: source.name,
      publishedAt: publishedAt.toISOString(),
      summary,
      topics,
      categories,
      isDemo: false,
    });
  }

  return articles;
}

async function fetchSource(source) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const response = await fetch(source.url, {
      signal: controller.signal,
      redirect: 'follow',
      headers: {
        'user-agent':
          'OrbitaPersonalDashboard/1.0 (RSS reader; local single-user project)',
        accept: 'application/rss+xml, application/xml, text/xml, */*',
      },
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const body = await response.text();
    if (!body.trim()) throw new Error('Пустой ответ');
    const articles = parseFeed(body, source);
    if (articles.length === 0) throw new Error('В ленте нет материалов');

    return {
      ok: true,
      articles: articles.slice(0, ITEMS_PER_SOURCE),
      status: {
        key: source.key,
        name: source.name,
        homepage: source.homepage,
        status: 'ok',
        count: Math.min(articles.length, ITEMS_PER_SOURCE),
      },
    };
  } catch (error) {
    const message =
      error?.name === 'AbortError'
        ? 'Таймаут ответа'
        : error instanceof Error
          ? error.message
          : 'Неизвестная ошибка';
    return {
      ok: false,
      articles: [],
      status: {
        key: source.key,
        name: source.name,
        homepage: source.homepage,
        status: 'error',
        count: 0,
        error: message,
      },
    };
  } finally {
    clearTimeout(timer);
  }
}

function dedupeAndSort(articles) {
  const seenLinks = new Set();
  const seenTitles = new Set();
  const result = [];

  for (const article of [...articles].sort(
    (a, b) => new Date(b.publishedAt) - new Date(a.publishedAt),
  )) {
    const titleKey = article.title.toLowerCase().replace(/\s+/g, ' ').trim();
    if (seenTitles.has(titleKey)) continue;
    if (article.link && seenLinks.has(article.link)) continue;
    seenTitles.add(titleKey);
    if (article.link) seenLinks.add(article.link);
    result.push(article);
  }

  return result.slice(0, MAX_ARTICLES);
}

function demoArticles(now = Date.now()) {
  /**
   * These fallbacks are intentionally labelled as demo content in the API
   * (`isDemo: true`), prefixed with "[ДЕМО]" and linked nowhere. They help
   * exercise ranking and adaptation when the machine has no outbound
   * network access without ever pretending to be real reporting.
   */
  const samples = [
    {
      title: '[ДЕМО] Городские библиотеки открыли мастерские цифрового ремонта',
      source: 'Демо-лента',
      sourceKey: 'demo-tech',
      topics: ['technology', 'culture'],
      summary:
        'Пример материала для проверки интерфейса: вымышленная новость о технологиях и культуре. Не является реальным событием.',
      hoursAgo: 1,
    },
    {
      title: '[ДЕМО] Учёные показали карту ночного неба, собранную маленьким телескопом',
      source: 'Демо-наука',
      sourceKey: 'demo-science',
      topics: ['science'],
      summary:
        'Демонстрационная карточка о науке: как может выглядеть объяснение темы и ссылка на источник.',
      hoursAgo: 2,
    },
    {
      title: '[ДЕМО] Рынок утреннего кофе вырос вокруг локальных обжарщиков',
      source: 'Демо-бизнес',
      sourceKey: 'demo-business',
      topics: ['business'],
      summary:
        'Вымышленный сюжет для демонстрации бизнес-темы, адаптации и кнопок «интересно / не интересно».',
      hoursAgo: 3,
    },
    {
      title: '[ДЕМО] В городе N обсудили новый маршрут ночного транспорта',
      source: 'Демо-город',
      sourceKey: 'demo-city',
      topics: ['world', 'travel'],
      summary:
        'Пример нейтральной городской новости. Все совпадения с реальными событиями случайны.',
      hoursAgo: 4,
    },
    {
      title: '[ДЕМО] Сборная по настольному теннису провела открытую тренировку',
      source: 'Демо-спорт',
      sourceKey: 'demo-sport',
      topics: ['sports'],
      summary:
        'Демонстрационная спортивная карточка: используется только для проверки сортировки и фильтров.',
      hoursAgo: 5,
    },
    {
      title: '[ДЕМО] Театр показал эскиз спектакля о привычках большого города',
      source: 'Демо-культура',
      sourceKey: 'demo-culture',
      topics: ['culture'],
      summary:
        'Вымышленная культурная новость для демонстрации тематических меток.',
      hoursAgo: 7,
    },
    {
      title: '[ДЕМО] Исследование: короткая прогулка помогает переключить внимание',
      source: 'Демо-здоровье',
      sourceKey: 'demo-health',
      topics: ['health', 'science'],
      summary:
        'Пример материала о здоровье. Не является медицинской рекомендацией или реальным исследованием.',
      hoursAgo: 9,
    },
    {
      title: '[ДЕМО] Инди-студия показала игру о сортировке космического мусора',
      source: 'Демо-игры',
      sourceKey: 'demo-games',
      topics: ['gaming', 'technology'],
      summary:
        'Демонстрационная новость об игре: показывает, как темы «Игры» и «Технологии» влияют на порядок.',
      hoursAgo: 11,
    },
    {
      title: '[ДЕМО] На окраине города высадили карманный лес из местных растений',
      source: 'Демо-эко',
      sourceKey: 'demo-eco',
      topics: ['ecology', 'world'],
      summary:
        'Вымышленный экологический сюжет для проверки тематической адаптации ленты.',
      hoursAgo: 13,
    },
    {
      title: '[ДЕМО] Электробусы вышли на новый кольцевой маршрут',
      source: 'Демо-авто',
      sourceKey: 'demo-auto',
      topics: ['auto', 'travel'],
      summary:
        'Пример транспортной новости. Служит заглушкой, когда RSS-источники недоступны.',
      hoursAgo: 16,
    },
  ];

  return samples.map((sample, index) => ({
    id: articleId(null, sample.title, sample.sourceKey),
    title: sample.title,
    link: null,
    sourceKey: sample.sourceKey,
    source: sample.source,
    publishedAt: new Date(now - sample.hoursAgo * 3_600_000).toISOString(),
    summary: sample.summary,
    topics: sample.topics,
    categories: [],
    isDemo: true,
    demoOrder: index,
  }));
}

function sourceWarning(status) {
  return `${status.name}: ${status.error ?? 'недоступен'}`;
}

export async function loadNews({ force = false } = {}) {
  if (!force && cache && Date.now() - cache.fetchedAt < CACHE_TTL_MS) {
    return { ...cache, cached: true };
  }
  if (pendingFetch) return pendingFetch;

  pendingFetch = (async () => {
    const results = await Promise.all(NEWS_SOURCES.map((source) => fetchSource(source)));
    const sourceStatus = results.map((item) => item.status);
    const liveArticles = dedupeAndSort(results.flatMap((item) => item.articles));
    const failures = sourceStatus.filter((item) => item.status === 'error');
    const fetchedAt = Date.now();

    if (liveArticles.length === 0) {
      if (cache?.articles?.length && !cache.demo) {
        const warnings = [
          'Не удалось обновить ленту. Показаны последние загруженные материалы.',
          ...failures.map(sourceWarning),
        ];
        cache = {
          ...cache,
          mode: 'stale',
          sourceStatus,
          warnings,
          cached: true,
          lastAttemptAt: new Date(fetchedAt).toISOString(),
        };
        return cache;
      }

      const demo = demoArticles(fetchedAt);
      cache = {
        articles: demo,
        fetchedAt,
        fetchedAtISO: new Date(fetchedAt).toISOString(),
        sourceStatus,
        mode: 'demo',
        demo: true,
        warnings: [
          'Источники новостей недоступны. Показаны демонстрационные материалы — это не реальные новости.',
          ...failures.map(sourceWarning),
        ],
        cached: false,
      };
      return cache;
    }

    cache = {
      articles: liveArticles,
      fetchedAt,
      fetchedAtISO: new Date(fetchedAt).toISOString(),
      sourceStatus,
      mode: failures.length > 0 ? 'mixed' : 'live',
      demo: false,
      warnings: failures.map(sourceWarning),
      cached: false,
    };
    return cache;
  })();

  try {
    return await pendingFetch;
  } finally {
    pendingFetch = null;
  }
}

export function findArticle(articleId) {
  return cache?.articles?.find((article) => article.id === articleId) ?? null;
}

export function clearNewsCache() {
  cache = null;
}

export const newsConfig = {
  cacheTtlMs: CACHE_TTL_MS,
  fetchTimeoutMs: FETCH_TIMEOUT_MS,
  itemsPerSource: ITEMS_PER_SOURCE,
  maxArticles: MAX_ARTICLES,
};
