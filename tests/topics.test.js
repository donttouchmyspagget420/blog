import test from 'node:test';
import assert from 'node:assert/strict';

import { classifyTopics } from '../src/topics.js';
import { sanitizeInterests } from '../src/interests.js';

test('classifier finds the strongest two topics', () => {
  const topics = classifyTopics({
    title: 'Новая нейросеть для смартфонов',
    description: 'Компания представила алгоритм искусственного интеллекта.',
  });
  assert.equal(topics[0], 'technology');
  assert.ok(topics.length <= 2);
});

test('title matches weigh more and max two topics are returned', () => {
  const topics = classifyTopics({
    title: 'Учёные нашли воду на Марсе',
    description: 'Исследование космоса связано с изменением климата.',
    categories: ['Наука'],
  });
  assert.equal(topics.length, 2);
  assert.equal(topics[0], 'science');
  assert.ok(topics.includes('ecology'));
});

test('keywords in description and categories are considered', () => {
  const topics = classifyTopics({
    title: 'Матч закончился со счётом 2:2',
    description: 'Голы забили футболисты обеих команд.',
    categories: ['Спорт'],
  });
  assert.ok(topics.includes('sports'));
});

test('unknown text falls back to the source default topic', () => {
  assert.deepEqual(classifyTopics({ title: 'Короткая заметка', sourceKey: 'habr' }), [
    'technology',
  ]);
  assert.deepEqual(classifyTopics({ title: 'Короткая заметка', sourceKey: 'colta' }), [
    'culture',
  ]);
  assert.deepEqual(classifyTopics({ title: 'Короткая заметка', sourceKey: 'unknown' }), [
    'world',
  ]);
});

test('stems only match at word starts to avoid false positives', () => {
  const spec = classifyTopics({
    title: 'Спецоперация, 7 декабря: ВСУ за сутки потеряли 1135 боевиков',
  });
  assert.equal(spec[0], 'world');
  assert.ok(!spec.includes('culture'));

  const operation = classifyTopics({ title: 'Операция прошла успешно' });
  assert.ok(!operation.includes('culture'));

  const software = classifyTopics({ title: 'Обзор software для команд' });
  assert.equal(software[0], 'technology');
  assert.ok(!software.includes('world'));

  const opera = classifyTopics({ title: 'Оперный театр открыл сезон' });
  assert.equal(opera[0], 'culture');
});

test('interest sanitization keeps known unique keys only', () => {
  assert.deepEqual(
    sanitizeInterests(['science', 'science', 'auto', 'nope', null, 7]),
    ['science', 'auto'],
  );
  assert.deepEqual(sanitizeInterests('science'), []);
  assert.deepEqual(sanitizeInterests(undefined), []);
});
