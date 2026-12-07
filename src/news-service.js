import { getProfile, listFeedback } from './db.js';
import { newsConfig, findArticle, loadNews } from './news-fetcher.js';
import { buildAdaptation, rankArticles } from './ranking.js';

function sourceSummary(sourceStatus) {
  const ok = sourceStatus.filter((item) => item.status === 'ok').length;
  return { ok, total: sourceStatus.length };
}

export async function buildFeed({ force = false } = {}) {
  const raw = await loadNews({ force });
  const profile = getProfile();
  const feedback = listFeedback();
  const ranked = rankArticles({
    articles: raw.articles,
    profile,
    feedback,
    now: Date.now(),
  });

  return {
    articles: ranked.articles,
    meta: {
      mode: raw.mode,
      isDemo: Boolean(raw.demo) || raw.mode === 'demo',
      fetchedAt: raw.fetchedAtISO ?? new Date(raw.fetchedAt).toISOString(),
      cached: Boolean(raw.cached),
      sourceStatus: raw.sourceStatus,
      sourceSummary: sourceSummary(raw.sourceStatus),
      warnings: raw.warnings ?? [],
      adaptation: ranked.adaptation,
      ranking: ranked.adaptation.ranking,
      fetchConfig: newsConfig,
      profile: {
        interests: profile.interests,
        hasBirthDate: Boolean(profile.birthDate),
        displayName: profile.displayName,
      },
    },
  };
}

export async function getAdaptation() {
  const profile = getProfile();
  return buildAdaptation(profile, listFeedback());
}

export async function resolveArticle(articleId) {
  await loadNews();
  return findArticle(articleId);
}
