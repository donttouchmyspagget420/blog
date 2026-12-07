import test from 'node:test';
import assert from 'node:assert/strict';

import {
  addDaysISO,
  ageOn,
  daysBetween,
  isValidISODate,
  parseMonthKey,
  todayISO,
} from '../src/date.js';
import { getZodiac } from '../src/zodiac.js';
import {
  ApiError,
  validateBirthDate,
  validateDateParam,
  validateHabitInput,
  validateProfileInput,
} from '../src/validation.js';

test('todayISO keeps the local calendar date', () => {
  assert.equal(todayISO(new Date(2026, 11, 7, 23, 59)), '2026-12-07');
  assert.equal(todayISO(new Date(2026, 0, 1, 0, 1)), '2026-01-01');
});

test('isValidISODate accepts real dates and rejects impossible ones', () => {
  assert.equal(isValidISODate('2024-02-29'), true);
  assert.equal(isValidISODate('2023-02-29'), false);
  assert.equal(isValidISODate('2026-04-31'), false);
  assert.equal(isValidISODate('2026-13-01'), false);
  assert.equal(isValidISODate('2026-00-10'), false);
  assert.equal(isValidISODate('2026-1-1'), false);
  assert.equal(isValidISODate(''), false);
  assert.equal(isValidISODate(null), false);
});

test('addDaysISO crosses months, years and leap days', () => {
  assert.equal(addDaysISO('2024-02-28', 1), '2024-02-29');
  assert.equal(addDaysISO('2024-02-28', 2), '2024-03-01');
  assert.equal(addDaysISO('2025-12-31', 1), '2026-01-01');
  assert.equal(addDaysISO('2026-03-01', -1), '2026-02-28');
  assert.equal(daysBetween('2026-02-28', '2026-03-01'), 1);
});

test('ageOn counts completed years only', () => {
  assert.equal(ageOn('2000-06-15', '2026-06-14'), 25);
  assert.equal(ageOn('2000-06-15', '2026-06-15'), 26);
  assert.equal(ageOn('2000-06-15', '2026-06-16'), 26);
  assert.equal(ageOn('2024-02-29', '2025-02-28'), 0);
  assert.equal(ageOn('2024-02-29', '2025-03-01'), 1);
  assert.equal(ageOn('2026-12-08', '2026-12-07'), null);
});

test('parseMonthKey validates the supported range', () => {
  assert.deepEqual(parseMonthKey('2026-12'), { year: 2026, month: 12 });
  assert.equal(parseMonthKey('2026-13'), null);
  assert.equal(parseMonthKey('1899-12'), null);
  assert.equal(parseMonthKey('2026-1'), null);
  assert.equal(parseMonthKey(undefined), null);
});

test('zodiac boundaries are inclusive and handle the new year', () => {
  const cases = [
    ['1990-01-19', 'capricorn'],
    ['1990-01-20', 'aquarius'],
    ['1990-02-18', 'aquarius'],
    ['1990-02-19', 'pisces'],
    ['1990-03-20', 'pisces'],
    ['1990-03-21', 'aries'],
    ['1990-07-22', 'cancer'],
    ['1990-07-23', 'leo'],
    ['1990-08-22', 'leo'],
    ['1990-08-23', 'virgo'],
    ['1990-12-21', 'sagittarius'],
    ['1990-12-22', 'capricorn'],
  ];
  for (const [date, key] of cases) {
    assert.equal(getZodiac(date)?.key, key, date);
  }
  assert.equal(getZodiac('2026-02-30'), null);
  assert.equal(getZodiac(null), null);
});

test('validateBirthDate rejects missing, invalid, future and ancient dates', () => {
  const today = '2026-12-07';
  assert.ok(validateBirthDate('', { today }).error);
  assert.match(validateBirthDate('2026-02-30', { today }).error, /реальной/);
  assert.match(validateBirthDate('2026-12-08', { today }).error, /будущем/);
  assert.match(validateBirthDate('1899-12-31', { today }).error, /1900/);
  assert.match(validateBirthDate('1900-01-01', { today }).error, /120/);
  const ok = validateBirthDate('1990-01-15', { today });
  assert.equal(ok.error, undefined);
  assert.equal(ok.value, '1990-01-15');
  assert.equal(ok.age, 36);
});

test('validateProfileInput trims values and sanitizes interests', () => {
  const result = validateProfileInput(
    {
      displayName: '  Алексей  ',
      birthDate: '1990-01-15',
      interests: ['technology', 'technology', 'science', 'unknown', 42],
    },
    { today: '2026-12-07' },
  );
  assert.equal(result.displayName, 'Алексей');
  assert.deepEqual(result.interests, ['technology', 'science']);

  assert.throws(
    () =>
      validateProfileInput(
        { birthDate: '2026-12-08', interests: [] },
        { today: '2026-12-07' },
      ),
    (error) =>
      error instanceof ApiError &&
      error.status === 400 &&
      typeof error.details.birthDate === 'string',
  );
});

test('validateHabitInput normalizes the name and validates color', () => {
  assert.deepEqual(validateHabitInput({ name: '  Читать   книгу ', color: '#2F6F5E' }), {
    name: 'Читать книгу',
    color: '#2f6f5e',
  });
  assert.deepEqual(validateHabitInput({ name: 'Прогулка' }), {
    name: 'Прогулка',
    color: '#e45431',
  });
  assert.throws(() => validateHabitInput({ name: 'x' }), ApiError);
  assert.throws(() => validateHabitInput({ name: 'Прогулка', color: 'red' }), ApiError);
});

test('validateDateParam allows past dates but not the future', () => {
  assert.equal(validateDateParam(undefined, { today: '2026-12-07' }), '2026-12-07');
  assert.equal(validateDateParam('2020-01-01', { today: '2026-12-07' }), '2020-01-01');
  assert.throws(
    () => validateDateParam('2026-12-08', { today: '2026-12-07' }),
    (error) => error instanceof ApiError && error.code === 'FUTURE_DATE',
  );
  assert.equal(
    validateDateParam('2026-12-08', { today: '2026-12-07', allowFuture: true }),
    '2026-12-08',
  );
  assert.throws(
    () => validateDateParam('07.12.2026', { today: '2026-12-07' }),
    (error) => error instanceof ApiError && error.code === 'INVALID_DATE',
  );
});
