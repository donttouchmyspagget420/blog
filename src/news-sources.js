/**
 * Public RSS feeds used for the live news tile. No API key is required.
 * Add or remove sources here — the UI builds the availability report from
 * this list automatically. `defaultTopic` is a fallback for articles whose
 * text does not match any classifier keyword.
 */
export const NEWS_SOURCES = [
  {
    key: 'lenta',
    name: 'Lenta.ru',
    url: 'https://lenta.ru/rss/news',
    homepage: 'https://lenta.ru',
    defaultTopic: 'world',
  },
  {
    key: 'ria',
    name: 'РИА Новости',
    url: 'https://ria.ru/export/rss2/archive/index.xml',
    homepage: 'https://ria.ru',
    defaultTopic: 'world',
  },
  {
    key: 'tass',
    name: 'ТАСС',
    url: 'https://tass.ru/rss/v2.xml',
    homepage: 'https://tass.ru',
    defaultTopic: 'world',
  },
  {
    key: 'habr',
    name: 'Habr',
    url: 'https://habr.com/ru/rss/news/?fl=ru',
    homepage: 'https://habr.com',
    defaultTopic: 'technology',
  },
  {
    key: '3dnews',
    name: '3DNews',
    url: 'https://3dnews.ru/news/rss/',
    homepage: 'https://3dnews.ru',
    defaultTopic: 'technology',
  },
  {
    key: 'nplus1',
    name: 'N + 1',
    url: 'https://nplus1.ru/rss',
    homepage: 'https://nplus1.ru',
    defaultTopic: 'science',
  },
  {
    key: 'championat',
    name: 'Чемпионат',
    url: 'https://www.championat.com/rss/news/',
    homepage: 'https://www.championat.com',
    defaultTopic: 'sports',
  },
  {
    key: 'colta',
    name: 'Colta.ru',
    url: 'https://www.colta.ru/rss',
    homepage: 'https://www.colta.ru',
    defaultTopic: 'culture',
  },
  {
    key: 'bbc',
    name: 'BBC News',
    url: 'https://feeds.bbci.co.uk/news/world/rss.xml',
    homepage: 'https://www.bbc.com/news',
    defaultTopic: 'world',
  },
];
