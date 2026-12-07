import { INTERESTS, getInterest, interestLabel } from './interests.js';

export const RANKING = {
  recencyMax: 24,
  interestPrimary: 30,
  interestSecondary: 8,
  topicUnit: 12,
  topicCap: 36,
  sourceUnit: 6,
  sourceCap: 18,
  feedbackNetCap: 3,
  maxPerSource: 4,
  feedSize: 18,
};

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

function recencyScore(publishedAt, now) {
  const timestamp = new Date(publishedAt).getTime();
  if (!Number.isFinite(timestamp)) return 0;
  const hours = Math.max(0, now - timestamp) / 3_600_000;
  return Math.round(RANKING.recencyMax * Math.exp(-hours / 36));
}

export function aggregateFeedback(feedback) {
  const topicMap = new Map();
  const sourceMap = new Map();
  const byArticle = new Map();
  let lastVoteAt = null;

  for (const row of feedback) {
    byArticle.set(row.articleId, row);
    if (!lastVoteAt || row.updatedAt > lastVoteAt) lastVoteAt = row.updatedAt;

    for (const topic of row.topics) {
      if (!getInterest(topic)) continue;
      const stats = topicMap.get(topic) ?? {
        key: topic,
        label: interestLabel(topic),
        likes: 0,
        dislikes: 0,
      };
      if (row.vote > 0) stats.likes += 1;
      else stats.dislikes += 1;
      topicMap.set(topic, stats);
    }

    const sourceKey = row.sourceKey || row.source;
    const source = sourceMap.get(sourceKey) ?? {
      key: sourceKey,
      label: row.source,
      likes: 0,
      dislikes: 0,
    };
    if (row.vote > 0) source.likes += 1;
    else source.dislikes += 1;
    sourceMap.set(sourceKey, source);
  }

  const topicStats = [...topicMap.values()]
    .map((stats) => {
      const net = stats.likes - stats.dislikes;
      const clamped = clamp(net, -RANKING.feedbackNetCap, RANKING.feedbackNetCap);
      return {
        ...stats,
        net,
        clamped,
        effect: clamped * RANKING.topicUnit,
        isInterest: false,
      };
    })
    .sort((a, b) => Math.abs(b.effect) - Math.abs(a.effect) || a.label.localeCompare(b.label));

  const sourceStats = [...sourceMap.values()]
    .map((stats) => {
      const net = stats.likes - stats.dislikes;
      const clamped = clamp(net, -RANKING.feedbackNetCap, RANKING.feedbackNetCap);
      return {
        ...stats,
        net,
        clamped,
        effect: clamped * RANKING.sourceUnit,
      };
    })
    .sort((a, b) => Math.abs(b.effect) - Math.abs(a.effect) || a.label.localeCompare(b.label));

  return {
    topicStats,
    sourceStats,
    byArticle,
    totalVotes: feedback.length,
    lastVoteAt,
  };
}

export function buildAdaptation(profile, feedback) {
  const aggregate = aggregateFeedback(feedback);
  const feedbackTopics = new Set(aggregate.topicStats.map((item) => item.key));
  const topics = INTERESTS.filter(
    (interest) => profile.interests.includes(interest.key) || feedbackTopics.has(interest.key),
  ).map((interest) => {
    const stats = aggregate.topicStats.find((item) => item.key === interest.key);
    return (
      stats ?? {
        key: interest.key,
        label: interest.label,
        likes: 0,
        dislikes: 0,
        net: 0,
        clamped: 0,
        effect: 0,
        isInterest: false,
      }
    );
  }).map((stats) => ({
    ...stats,
    isInterest: profile.interests.includes(stats.key),
    emoji: getInterest(stats.key)?.emoji ?? '•',
  }));

  const totalVotes = aggregate.totalVotes;
  return {
    totalVotes,
    lastVoteAt: aggregate.lastVoteAt,
    interests: profile.interests.map((key) => ({
      key,
      label: interestLabel(key),
      emoji: getInterest(key)?.emoji ?? '•',
    })),
    topics,
    sources: aggregate.sourceStats,
    hasSignals: totalVotes > 0,
    ranking: { ...RANKING },
    notes: [
      'Каждая отметка «интересно» добавляет +1 к каждой теме материала, «не интересно» — −1.',
      `Влияние темы ограничено ±${RANKING.feedbackNetCap * RANKING.topicUnit} баллами, источника — ±${RANKING.sourceCap}.`,
      'Знак материала зависит и от того, какие темы вы указали в профиле.',
    ],
  };
}

export function rankArticles({ articles, profile, feedback, now = Date.now() }) {
  const aggregate = aggregateFeedback(feedback);
  const topicWeight = new Map(aggregate.topicStats.map((item) => [item.key, item]));
  const sourceWeight = new Map(aggregate.sourceStats.map((item) => [item.key, item]));

  const scored = articles.map((article) => {
    const reasons = [];
    const recency = recencyScore(article.publishedAt, now);
    let score = recency;

    const topics = article.topics ?? [];
    const interestMatches = topics.filter((topic) => profile.interests.includes(topic));
    if (interestMatches.length > 0) {
      const primary = interestMatches[0];
      score += RANKING.interestPrimary;
      reasons.push({
        type: 'interest',
        text: `Тема «${interestLabel(primary)}» есть в ваших интересах`,
        delta: RANKING.interestPrimary,
      });
      for (const extra of interestMatches.slice(1)) {
        score += RANKING.interestSecondary;
        reasons.push({
          type: 'interest',
          text: `Ещё одна ваша тема: «${interestLabel(extra)}»`,
          delta: RANKING.interestSecondary,
        });
      }
    }

    let topicApplied = 0;
    for (const topic of topics) {
      const stats = topicWeight.get(topic);
      if (!stats || stats.net === 0) continue;
      const sign = Math.sign(stats.effect);
      const allowed = RANKING.topicCap - Math.abs(topicApplied);
      if (allowed <= 0) break;
      const contribution = sign * Math.min(Math.abs(stats.effect), allowed);
      topicApplied += contribution;
      score += contribution;
      reasons.push({
        type: contribution > 0 ? 'positive' : 'negative',
        text: `Ваши отметки по теме «${stats.label}»: ${stats.likes} «интересно» и ${stats.dislikes} «не интересно»`,
        delta: contribution,
      });
    }

    const sourceStats = sourceWeight.get(article.sourceKey);
    if (sourceStats && sourceStats.effect !== 0) {
      const contribution = clamp(sourceStats.effect, -RANKING.sourceCap, RANKING.sourceCap);
      score += contribution;
      reasons.push({
        type: contribution > 0 ? 'positive' : 'negative',
        text: `Ваши отметки у источника «${article.source}»: ${sourceStats.likes} «интересно» и ${sourceStats.dislikes} «не интересно»`,
        delta: contribution,
      });
    }

    if (recency > 0) {
      reasons.push({
        type: 'recency',
        text: 'Свежесть публикации',
        delta: recency,
      });
    }

    if (reasons.length === 0) {
      reasons.push({
        type: 'general',
        text: 'Общая повестка: совпадений с интересами пока нет',
        delta: 0,
      });
    }

    return {
      ...article,
      score,
      reasons,
      vote: aggregate.byArticle.get(article.id)?.vote ?? 0,
    };
  });

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return new Date(b.publishedAt) - new Date(a.publishedAt);
  });

  // Keep the feed varied: no more than N articles from one outlet while
  // there are enough alternatives. This is a soft rule, not a hidden
  // re-ranking: the order remains the score order.
  const selected = [];
  const perSource = new Map();
  for (const article of scored) {
    if (selected.length >= RANKING.feedSize) break;
    const count = perSource.get(article.sourceKey) ?? 0;
    if (count >= RANKING.maxPerSource) continue;
    perSource.set(article.sourceKey, count + 1);
    selected.push(article);
  }
  if (selected.length < RANKING.feedSize) {
    const selectedIds = new Set(selected.map((article) => article.id));
    for (const article of scored) {
      if (selected.length >= RANKING.feedSize) break;
      if (selectedIds.has(article.id)) continue;
      selected.push(article);
      selectedIds.add(article.id);
    }
  }

  const articlesWithRank = selected.map((article, index) => ({ ...article, rank: index + 1 }));
  return {
    articles: articlesWithRank,
    adaptation: {
      ...buildAdaptation(profile, feedback),
      totalArticles: articles.length,
      shownArticles: articlesWithRank.length,
    },
  };
}
