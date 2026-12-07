import test from 'node:test';
import assert from 'node:assert/strict';

import {
  RANKING,
  aggregateFeedback,
  buildAdaptation,
  rankArticles,
} from '../src/ranking.js';

const NOW = Date.parse('2026-12-07T12:00:00Z');

function article(overrides = {}) {
  return {
    id: overrides.id ?? 'article',
    title: overrides.title ?? 'Заголовок',
    link: null,
    sourceKey: overrides.sourceKey ?? 'source',
    source: overrides.source ?? 'Источник',
    publishedAt: overrides.publishedAt ?? new Date(NOW).toISOString(),
    summary: '',
    topics: overrides.topics ?? [],
    isDemo: false,
    ...overrides,
  };
}

function feedback(articleId, topics, sourceKey, vote) {
  return {
    articleId,
    topics,
    sourceKey,
    source: 'Источник',
    vote,
    updatedAt: new Date(NOW).toISOString(),
  };
}

test('profile interests boost matching articles and explain why', () => {
  const tech = article({
    id: 'tech',
    sourceKey: 'tech-source',
    topics: ['technology', 'science'],
  });
  const sport = article({ id: 'sport', sourceKey: 'sport-source', topics: ['sports'] });
  const result = rankArticles({
    articles: [sport, tech],
    profile: { interests: ['technology', 'science'] },
    feedback: [],
    now: NOW,
  });

  assert.equal(result.articles[0].id, 'tech');
  assert.equal(result.articles[0].score, RANKING.interestPrimary + RANKING.interestSecondary + RANKING.recencyMax);
  const deltas = result.articles[0].reasons.map((reason) => reason.delta);
  assert.ok(deltas.includes(RANKING.interestPrimary));
  assert.ok(deltas.includes(RANKING.interestSecondary));
  assert.ok(deltas.includes(RANKING.recencyMax));
  assert.equal(result.articles[1].vote, 0);
});

test('recency breaks ties and fades with age', () => {
  const fresh = article({
    id: 'fresh',
    publishedAt: new Date(NOW).toISOString(),
  });
  const old = article({
    id: 'old',
    publishedAt: new Date(NOW - 72 * 3_600_000).toISOString(),
  });
  const result = rankArticles({
    articles: [old, fresh],
    profile: { interests: [] },
    feedback: [],
    now: NOW,
  });
  assert.equal(result.articles[0].id, 'fresh');
  assert.ok(result.articles[0].score > result.articles[1].score);
  assert.ok(result.articles[1].score >= 0);
});

test('positive topic and source feedback move an article up', () => {
  const tech = article({ id: 'tech', sourceKey: 'tech-source', topics: ['technology'] });
  const sport = article({ id: 'sport', sourceKey: 'sport-source', topics: ['sports'] });
  const result = rankArticles({
    articles: [sport, tech],
    profile: { interests: [] },
    feedback: [feedback('voted', ['technology'], 'tech-source', 1)],
    now: NOW,
  });

  assert.equal(result.articles[0].id, 'tech');
  assert.equal(result.articles[0].vote, 0);
  assert.equal(result.articles[0].score, RANKING.recencyMax + RANKING.topicUnit + RANKING.sourceUnit);
  assert.ok(result.articles[0].reasons.some((reason) => reason.delta === RANKING.topicUnit));
  assert.ok(result.articles[0].reasons.some((reason) => reason.delta === RANKING.sourceUnit));
});

test('negative feedback lowers a topic and a source', () => {
  const tech = article({ id: 'tech', sourceKey: 'tech-source', topics: ['technology'] });
  const sport = article({ id: 'sport', sourceKey: 'sport-source', topics: ['sports'] });
  const result = rankArticles({
    articles: [sport, tech],
    profile: { interests: [] },
    feedback: [feedback('voted', ['technology'], 'tech-source', -1)],
    now: NOW,
  });

  assert.equal(result.articles[0].id, 'sport');
  assert.equal(result.articles[0].score, RANKING.recencyMax);
  assert.equal(
    result.articles[1].score,
    RANKING.recencyMax - RANKING.topicUnit - RANKING.sourceUnit,
  );
});

test('topic and source effects are capped', () => {
  const votes = Array.from({ length: 10 }, (_, index) =>
    feedback(`vote-${index}`, ['technology'], 'voted-source', 1),
  );
  const result = rankArticles({
    articles: [
      article({
        id: 'tech',
        sourceKey: 'voted-source',
        topics: ['technology'],
      }),
    ],
    profile: { interests: [] },
    feedback: votes,
    now: NOW,
  });

  const deltas = result.articles[0].reasons.map((reason) => reason.delta);
  assert.ok(deltas.includes(RANKING.topicCap));
  assert.ok(deltas.includes(RANKING.sourceCap));
  assert.equal(result.articles[0].score, RANKING.recencyMax + RANKING.topicCap + RANKING.sourceCap);
});

test('combined topic feedback on one article is capped once', () => {
  const topics = ['technology', 'science', 'culture', 'sports'];
  const votes = topics.map((topic, index) =>
    feedback(`vote-${index}`, [topic], `source-${index}`, 1),
  );
  const result = rankArticles({
    articles: [
      article({ id: 'many', sourceKey: 'neutral-source', topics }),
    ],
    profile: { interests: [] },
    feedback: votes,
    now: NOW,
  });
  const topicDelta = result.articles[0].reasons
    .filter((reason) => reason.type === 'positive')
    .reduce((sum, reason) => sum + reason.delta, 0);
  assert.equal(topicDelta, RANKING.topicCap);
});

test('feed size is limited and sources are spread out', () => {
  const articles = [];
  for (let source = 0; source < 5; source += 1) {
    for (let index = 0; index < 10; index += 1) {
      articles.push(
        article({
          id: `s${source}-${index}`,
          sourceKey: `source-${source}`,
          source: `Источник ${source}`,
          publishedAt: new Date(NOW - (source * 10 + index) * 60_000).toISOString(),
        }),
      );
    }
  }
  const result = rankArticles({
    articles,
    profile: { interests: [] },
    feedback: [],
    now: NOW,
  });
  assert.equal(result.articles.length, RANKING.feedSize);
  const counts = new Map();
  for (const item of result.articles) {
    counts.set(item.sourceKey, (counts.get(item.sourceKey) ?? 0) + 1);
  }
  for (const count of counts.values()) {
    assert.ok(count <= RANKING.maxPerSource, `source had ${count} articles`);
  }
  assert.deepEqual(
    result.articles.map((item) => item.rank),
    Array.from({ length: RANKING.feedSize }, (_, index) => index + 1),
  );
});

test('feedback aggregation exposes likes, dislikes and clamped effects', () => {
  const rows = [
    feedback('a', ['technology'], 'tech-source', 1),
    feedback('b', ['technology'], 'tech-source', 1),
    feedback('c', ['sports'], 'sport-source', -1),
  ];
  const aggregate = aggregateFeedback(rows);
  const tech = aggregate.topicStats.find((item) => item.key === 'technology');
  const sports = aggregate.topicStats.find((item) => item.key === 'sports');
  const source = aggregate.sourceStats.find((item) => item.key === 'tech-source');

  assert.equal(aggregate.totalVotes, 3);
  assert.equal(tech.likes, 2);
  assert.equal(tech.effect, 2 * RANKING.topicUnit);
  assert.equal(sports.dislikes, 1);
  assert.equal(sports.effect, -RANKING.topicUnit);
  assert.equal(source.effect, 2 * RANKING.sourceUnit);

  const adaptation = buildAdaptation(
    { interests: ['technology', 'science'] },
    rows,
  );
  assert.equal(adaptation.totalVotes, 3);
  assert.equal(adaptation.hasSignals, true);
  assert.equal(adaptation.interests.length, 2);
  assert.ok(adaptation.topics.find((item) => item.key === 'technology').isInterest);
  assert.ok(adaptation.ranking.topicCap >= adaptation.ranking.topicUnit);
});
