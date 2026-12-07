import { createApp } from './src/app.js';
import { closeDb, dbPath } from './src/db.js';
import { loadNews } from './src/news-fetcher.js';

const PORT = Number(process.env.PORT ?? 3000);
const HOST = process.env.HOST ?? '0.0.0.0';

const app = createApp();

const server = app.listen(PORT, HOST, () => {
  console.log(`Орбита запущена: http://localhost:${PORT}`);
  console.log(`База данных: ${dbPath}`);
  // Warm the RSS cache in the background so the first visit sees content
  // instead of waiting for nine remote feeds.
  loadNews()
    .then((result) => {
      console.log(
        `Новости: режим ${result.mode}, материалов ${result.articles.length}, ` +
          `источников ${result.sourceStatus.filter((item) => item.status === 'ok').length}/${result.sourceStatus.length}`,
      );
    })
    .catch((error) => {
      console.warn('Не удалось прогреть кеш новостей:', error.message);
    });
});

function shutdown(signal) {
  console.log(`\n${signal}: завершаем работу…`);
  server.close(() => {
    try {
      closeDb();
    } finally {
      process.exit(0);
    }
  });
  setTimeout(() => process.exit(0), 5_000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

process.on('unhandledRejection', (reason) => {
  console.error('Необработанный промис:', reason);
});
