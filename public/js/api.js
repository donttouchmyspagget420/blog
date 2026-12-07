export class ApiError extends Error {
  constructor(message, { status, code, details } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details ?? null;
  }
}

async function request(path, { method = 'GET', body, signal } = {}) {
  const options = {
    method,
    headers: { accept: 'application/json' },
    signal,
  };
  if (body !== undefined) {
    options.headers['content-type'] = 'application/json';
    options.body = JSON.stringify(body);
  }

  let response;
  try {
    response = await fetch(path, options);
  } catch (error) {
    if (error?.name === 'AbortError') {
      throw new ApiError('Запрос занял слишком много времени. Попробуйте ещё раз.');
    }
    throw new ApiError('Нет связи с сервером. Проверьте, запущен ли он.');
  }

  const raw = await response.text();
  let data = null;
  if (raw) {
    try {
      data = JSON.parse(raw);
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    const payload = data?.error;
    throw new ApiError(
      payload?.message ?? `Ошибка ${response.status}. Попробуйте ещё раз.`,
      {
        status: response.status,
        code: payload?.code,
        details: payload?.details,
      },
    );
  }

  if (!data) {
    throw new ApiError('Сервер вернул пустой ответ.');
  }
  return data;
}

export const api = {
  getProfile() {
    return request('/api/profile');
  },
  saveProfile(profile) {
    return request('/api/profile', { method: 'PUT', body: profile });
  },
  getHabits(date) {
    return request(`/api/habits?date=${encodeURIComponent(date)}`);
  },
  addHabit(habit) {
    return request('/api/habits', { method: 'POST', body: habit });
  },
  deleteHabit(id) {
    return request(`/api/habits/${id}`, { method: 'DELETE' });
  },
  toggleHabit(id, date, done) {
    return request(`/api/habits/${id}/toggle`, {
      method: 'POST',
      body: { date, done },
    });
  },
  getCalendar(month) {
    return request(`/api/calendar?month=${encodeURIComponent(month)}`);
  },
  getEntertainment(date) {
    return request(`/api/entertainment?date=${encodeURIComponent(date)}`);
  },
  drawTarot() {
    return request('/api/entertainment/tarot', { method: 'POST' });
  },
  rollDice() {
    return request('/api/entertainment/dice', { method: 'POST' });
  },
  getNews({ force = false, signal } = {}) {
    return request(`/api/news${force ? '?refresh=1' : ''}`, { signal });
  },
  voteNews(articleId, vote) {
    return request('/api/news/feedback', {
      method: 'POST',
      body: { articleId, vote },
    });
  },
  getAdaptation() {
    return request('/api/news/adaptation');
  },
  resetAdaptation() {
    return request('/api/news/feedback/reset', { method: 'POST' });
  },
  resetAll() {
    return request('/api/reset', { method: 'POST', body: { confirm: 'RESET' } });
  },
};
