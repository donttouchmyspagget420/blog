import {
  ageOn,
  compareISODates,
  isValidISODate,
  todayISO,
} from './date.js';
import { sanitizeInterests } from './interests.js';

export class ApiError extends Error {
  constructor(status, code, message, details = undefined) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function validateBirthDate(value, { today = todayISO() } = {}) {
  if (typeof value !== 'string' || value.trim() === '') {
    return { error: 'Укажите дату рождения.' };
  }
  const date = value.trim();
  if (!isValidISODate(date)) {
    return { error: 'Дата рождения должна быть реальной датой в формате ГГГГ-ММ-ДД.' };
  }
  if (compareISODates(date, today) > 0) {
    return { error: 'Дата рождения не может быть в будущем.' };
  }
  if (date < '1900-01-01') {
    return { error: 'Поддерживаются даты не раньше 1900 года.' };
  }
  const age = ageOn(date, today);
  if (age === null || age > 120) {
    return { error: 'Проверьте дату рождения: возраст должен быть от 0 до 120 лет.' };
  }
  return { value: date, age };
}

export function validateProfileInput(body, { today = todayISO() } = {}) {
  const errors = {};
  const displayName =
    typeof body?.displayName === 'string' ? body.displayName.trim().slice(0, 60) : '';

  const birthCheck = validateBirthDate(body?.birthDate, { today });
  if (birthCheck.error) errors.birthDate = birthCheck.error;

  const rawInterests = body?.interests;
  if (rawInterests !== undefined && !Array.isArray(rawInterests)) {
    errors.interests = 'Интересы должны быть списком.';
  }
  const interests = sanitizeInterests(rawInterests ?? []);

  if (Object.keys(errors).length > 0) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Проверьте поля профиля.', errors);
  }

  return {
    displayName,
    birthDate: birthCheck.value,
    interests,
    age: birthCheck.age,
  };
}

export function validateHabitInput(body) {
  const errors = {};
  const name = typeof body?.name === 'string' ? body.name.trim().replace(/\s+/g, ' ') : '';
  if (name.length < 2) errors.name = 'Название должно быть не короче 2 символов.';
  if (name.length > 60) errors.name = 'Название должно быть не длиннее 60 символов.';
  const color = typeof body?.color === 'string' ? body.color.trim() : '#e45431';
  if (!/^#[0-9a-f]{6}$/i.test(color)) {
    errors.color = 'Выберите цвет из палитры.';
  }
  if (Object.keys(errors).length > 0) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Проверьте название привычки.', errors);
  }
  return { name, color: color.toLowerCase() };
}

export function validateDateParam(value, { today = todayISO(), allowFuture = false } = {}) {
  const date = value || today;
  if (!isValidISODate(date)) {
    throw new ApiError(400, 'INVALID_DATE', 'Дата должна быть в формате ГГГГ-ММ-ДД.');
  }
  if (!allowFuture && compareISODates(date, today) > 0) {
    throw new ApiError(400, 'FUTURE_DATE', 'Будущие дни пока недоступны.');
  }
  return date;
}

export function parseId(value) {
  const id = Number(value);
  if (!Number.isInteger(id) || id < 1) {
    throw new ApiError(400, 'INVALID_ID', 'Некорректный идентификатор.');
  }
  return id;
}
