import { api, ApiError } from './api.js';
import {
  addDays,
  ageOn,
  clamp,
  compareISO,
  formatDateFull,
  formatDateLong,
  formatDateShort,
  formatDateWithWeekday,
  formatMonth,
  formatTime,
  greetingFor,
  initials,
  isValidISODate,
  lastDayOfMonth,
  monthCursorFor,
  parseISODate,
  pluralize,
  relativeTime,
  todayISO,
  zodiacFor,
} from './format.js';

const FALLBACK_INTERESTS = [
  { key: 'technology', label: 'Технологии', emoji: '💻', hint: 'Гаджеты, ИИ, интернет' },
  { key: 'science', label: 'Наука', emoji: '🔬', hint: 'Исследования и космос' },
  { key: 'business', label: 'Бизнес', emoji: '📈', hint: 'Экономика и рынки' },
  { key: 'politics', label: 'Политика', emoji: '🏛️', hint: 'Власть и решения' },
  { key: 'world', label: 'В мире', emoji: '🌍', hint: 'Главные события' },
  { key: 'culture', label: 'Культура', emoji: '🎭', hint: 'Кино, музыка, книги' },
  { key: 'sports', label: 'Спорт', emoji: '⚽', hint: 'Матчи и спортсмены' },
  { key: 'health', label: 'Здоровье', emoji: '🫀', hint: 'Медицина и привычки' },
  { key: 'gaming', label: 'Игры', emoji: '🎮', hint: 'Видеоигры и киберспорт' },
  { key: 'travel', label: 'Путешествия', emoji: '✈️', hint: 'Маршруты и туризм' },
  { key: 'auto', label: 'Авто', emoji: '🚗', hint: 'Машины и дороги' },
  { key: 'ecology', label: 'Экология', emoji: '🌿', hint: 'Климат и природа' },
];

const HABIT_COLORS = [
  '#e45431',
  '#2f6f5e',
  '#355c9a',
  '#7b4bb7',
  '#b5476a',
  '#a46b1f',
  '#4b5563',
  '#2f7d7a',
];

const NEWS_PAGE_SIZE = 8;
const state = {
  today: todayISO(),
  selectedDate: todayISO(),
  monthCursor: monthCursorFor(todayISO()),
  profile: {
    profile: { displayName: '', birthDate: null, interests: [], updatedAt: null },
    age: null,
    zodiac: null,
    interests: FALLBACK_INTERESTS,
    today: todayISO(),
  },
  catalog: FALLBACK_INTERESTS,
  profileError: null,
  habits: null,
  habitsError: null,
  todaySummary: { done: 0, total: 0 },
  calendar: null,
  calendarError: null,
  news: null,
  newsError: null,
  visibleNews: NEWS_PAGE_SIZE,
  adaptation: null,
  entertainment: null,
  entertainmentError: null,
  loading: {
    profile: false,
    habits: false,
    calendar: false,
    entertainment: false,
    news: false,
  },
  busy: {
    profile: false,
    habit: false,
    tarot: false,
    dice: false,
    settingsReset: false,
  },
  tokens: {
    profile: 0,
    habits: 0,
    calendar: 0,
    entertainment: 0,
    news: 0,
    adaptation: 0,
  },
  selectedColor: HABIT_COLORS[0],
};

const els = {};
let settingsOffcanvas;
let habitModal;
let historyModal;
let confirmModal;
let confirmResolver = null;

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

function createElement(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function icon(className) {
  const node = document.createElement('i');
  node.className = className;
  node.setAttribute('aria-hidden', 'true');
  return node;
}

function monthKey(cursor = state.monthCursor) {
  return `${cursor.year}-${String(cursor.month).padStart(2, '0')}`;
}

function findCatalogItem(key) {
  return state.catalog.find((item) => item.key === key) ?? null;
}

function interestLabels(keys = state.profile.profile.interests) {
  return keys
    .map((key) => findCatalogItem(key)?.label ?? key)
    .filter(Boolean);
}

function cacheDom() {
  Object.assign(els, {
    headerDate: $('#headerDate'),
    headerStatus: $('#headerStatus'),
    headerStatusText: $('#headerStatus .header-status-text'),
    footerDate: $('#footerDate'),
    avatar: $('#avatar'),
    heroDate: $('#heroDate'),
    greeting: $('#greeting'),
    heroName: $('#heroName'),
    heroMessage: $('#heroMessage'),
    profileHint: $('#profileHint'),
    heroInterests: $('#heroInterests'),
    statAge: $('#statAge'),
    statAgeNote: $('#statAgeNote'),
    statZodiac: $('#statZodiac'),
    statZodiacSymbol: $('#statZodiacSymbol'),
    statZodiacNote: $('#statZodiacNote'),
    statHabits: $('#statHabits'),
    statHabitsNote: $('#statHabitsNote'),
    editProfileBtn: $('#editProfileBtn'),
    editProfileIcon: $('#editProfileIcon'),
    openSettingsTop: $('#openSettingsTop'),

    feedMode: $('#feedMode'),
    newsLogicBtn: $('#newsLogicBtn'),
    refreshNewsBtn: $('#refreshNewsBtn'),
    feedContextText: $('#feedContextText'),
    editInterestsBtn: $('#editInterestsBtn'),
    newsNotices: $('#newsNotices'),
    newsSkeleton: $('#newsSkeleton'),
    newsList: $('#newsList'),
    newsEmpty: $('#newsEmpty'),
    newsEmptyRetry: $('#newsEmptyRetry'),
    loadMoreNews: $('#loadMoreNews'),
    newsUpdated: $('#newsUpdated'),

    calendarGrid: $('#calendarGrid'),
    monthLabel: $('#monthLabel'),
    prevMonthBtn: $('#prevMonthBtn'),
    nextMonthBtn: $('#nextMonthBtn'),
    goTodayBtn: $('#goTodayBtn'),

    selectedDateLabel: $('#selectedDateLabel'),
    selectedDateBadge: $('#selectedDateBadge'),
    habitSummary: $('#habitSummary'),
    habitProgressNote: $('#habitProgressNote'),
    habitProgressTrack: $('#habitProgressTrack'),
    habitProgressBar: $('#habitProgressBar'),
    habitsList: $('#habitsList'),
    habitsEmpty: $('#habitsEmpty'),
    emptyAddHabitBtn: $('#emptyAddHabitBtn'),
    openHistoryBtn: $('#openHistoryBtn'),
    addHabitLink: $('#addHabitLink'),
    addHabitBtn: $('#addHabitBtn'),

    funDateLabel: $('#funDateLabel'),
    funLoading: $('#funLoading'),
    funBody: $('#funBody'),
    funError: $('#funError'),
    funRetryBtn: $('#funRetryBtn'),
    horoscopeBlock: $('#horoscopeBlock'),
    horoscopeEmpty: $('#horoscopeEmpty'),
    zodiacBadge: $('#zodiacBadge'),
    horoscopeDate: $('#horoscopeDate'),
    zodiacName: $('#zodiacName'),
    horoscopeElement: $('#horoscopeElement'),
    horoscopeText: $('#horoscopeText'),
    horoscopeMeta: $('#horoscopeMeta'),
    setupTag: $('#setupTag'),
    setupText: $('#setupText'),
    tarotCard: $('#tarotCard'),
    tarotFront: $('#tarotFront'),
    tarotNumeral: $('#tarotNumeral'),
    tarotSymbol: $('#tarotSymbol'),
    tarotName: $('#tarotName'),
    tarotOrientation: $('#tarotOrientation'),
    tarotMeaning: $('#tarotMeaning'),
    tarotKeywords: $('#tarotKeywords'),
    tarotStatus: $('#tarotStatus'),
    drawTarotBtn: $('#drawTarotBtn'),
    tarotRule: $('#tarotRule'),
    diceCounter: $('#diceCounter'),
    diceDie: $('#diceDie'),
    diceResult: $('#diceResult'),
    diceHint: $('#diceHint'),
    diceHistory: $('#diceHistory'),
    rollDiceBtn: $('#rollDiceBtn'),
    diceRule: $('#diceRule'),
    funDisclaimer: $('#funDisclaimer'),
    horoscopeSetupBtn: $('#horoscopeSetupBtn'),

    settingsCanvas: $('#settingsCanvas'),
    settingsBody: $('#settingsCanvas .offcanvas-body'),
    profileForm: $('#profileForm'),
    profileName: $('#profileName'),
    profileBirthDate: $('#profileBirthDate'),
    profilePreview: $('#profilePreview'),
    profileBirthError: $('#profileBirthError'),
    profileInterestsError: $('#profileInterestsError'),
    interestOptions: $('#interestOptions'),
    adaptationPanel: $('#adaptationPanel'),
    resetAdaptationBtn: $('#resetAdaptationBtn'),
    resetAllBtn: $('#resetAllBtn'),
    profileSaveStatus: $('#profileSaveStatus'),
    saveProfileBtn: $('#saveProfileBtn'),
    adaptationSection: $('#adaptationSection'),

    habitModal: $('#habitModal'),
    habitForm: $('#habitForm'),
    habitName: $('#habitName'),
    habitNameError: $('#habitNameError'),
    colorOptions: $('#colorOptions'),
    saveHabitBtn: $('#saveHabitBtn'),

    historyModal: $('#historyModal'),
    historyBody: $('#historyBody'),
    historySubtitle: $('#historySubtitle'),

    confirmModal: $('#confirmModal'),
    confirmTitle: $('#confirmTitle'),
    confirmText: $('#confirmText'),
    confirmActionBtn: $('#confirmActionBtn'),

    toastContainer: $('#toastContainer'),
    liveRegion: $('#liveRegion'),
  });
}

function initBootstrap() {
  if (!window.bootstrap) {
    showToast('Bootstrap не загрузился. Перезагрузите страницу.', 'error');
    return;
  }
  settingsOffcanvas = bootstrap.Offcanvas.getOrCreateInstance(els.settingsCanvas);
  habitModal = bootstrap.Modal.getOrCreateInstance(els.habitModal);
  historyModal = bootstrap.Modal.getOrCreateInstance(els.historyModal);
  confirmModal = bootstrap.Modal.getOrCreateInstance(els.confirmModal);

  els.confirmModal.addEventListener('hidden.bs.modal', () => {
    if (confirmResolver) {
      const resolve = confirmResolver;
      confirmResolver = null;
      resolve(false);
    }
    els.confirmActionBtn.disabled = false;
  });

  els.confirmActionBtn.addEventListener('click', () => {
    if (!confirmResolver) return;
    const resolve = confirmResolver;
    confirmResolver = null;
    resolve(true);
    confirmModal.hide();
  });
}

function setLiveRegion(message) {
  els.liveRegion.textContent = '';
  window.setTimeout(() => {
    els.liveRegion.textContent = message;
  }, 30);
}

function showToast(message, type = 'info', title = '') {
  if (!window.bootstrap || !els.toastContainer) return;
  const toastEl = createElement('div', `toast app-toast app-toast--${type}`);
  toastEl.setAttribute('role', type === 'error' ? 'alert' : 'status');
  toastEl.setAttribute('aria-live', type === 'error' ? 'assertive' : 'polite');
  toastEl.setAttribute('aria-atomic', 'true');

  const header = createElement('div', 'toast-header');
  const titleWrap = createElement('strong', 'me-auto', title || (type === 'error' ? 'Ошибка' : 'Орбита'));
  const close = createElement('button', 'btn-close btn-close-sm');
  close.type = 'button';
  close.setAttribute('data-bs-dismiss', 'toast');
  close.setAttribute('aria-label', 'Закрыть');
  header.append(titleWrap, close);

  const body = createElement('div', 'toast-body', message);
  toastEl.append(header, body);
  els.toastContainer.append(toastEl);
  toastEl.addEventListener('hidden.bs.toast', () => toastEl.remove());

  const instance = bootstrap.Toast.getOrCreateInstance(toastEl, {
    delay: type === 'error' ? 6500 : 4200,
  });
  instance.show();
}

function announce(message) {
  setLiveRegion(message);
}

function setHeaderStatus(mode, text) {
  if (!els.headerStatus) return;
  els.headerStatus.dataset.mode = mode;
  els.headerStatusText.textContent = text;
}

function busyButton(button, busy, busyText = 'Загрузка…') {
  if (!button) return;
  if (busy) {
    if (!button.dataset.originalHtml) button.dataset.originalHtml = button.innerHTML;
    button.disabled = true;
    button.classList.add('is-busy');
    button.innerHTML = '';
    const spinner = createElement('span', 'spinner-border spinner-border-sm');
    spinner.setAttribute('aria-hidden', 'true');
    const label = createElement('span', '', busyText);
    button.append(spinner, label);
  } else {
    button.disabled = false;
    button.classList.remove('is-busy');
    if (button.dataset.originalHtml) {
      button.innerHTML = button.dataset.originalHtml;
      delete button.dataset.originalHtml;
    }
  }
}

function askConfirm({
  title = 'Подтвердите действие',
  text,
  confirmLabel = 'Подтвердить',
  confirmClass = 'button--danger',
}) {
  els.confirmTitle.textContent = title;
  els.confirmText.textContent = text;
  els.confirmActionBtn.textContent = confirmLabel;
  els.confirmActionBtn.className = `button ${confirmClass}`;
  confirmModal.show();
  return new Promise((resolve) => {
    if (confirmResolver) confirmResolver(false);
    confirmResolver = resolve;
  });
}

function delay(ms) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

/* ------------------------------------------------------------------ */
/* Initial render and profile                                          */
/* ------------------------------------------------------------------ */

function renderStaticDates() {
  if (!isValidISODate(state.today)) state.today = todayISO();
  els.headerDate.textContent = formatDateFull(state.today);
  els.heroDate.textContent = formatDateWithWeekday(state.today);
  els.footerDate.textContent = state.today.slice(0, 4);
  els.profileBirthDate.max = state.today;
  els.profileBirthDate.min = '1900-01-01';
  renderSelectedDateLabels();
}

function renderSelectedDateLabels() {
  const isToday = state.selectedDate === state.today;
  els.selectedDateLabel.textContent = isToday
    ? `Сегодня, ${formatDateShort(state.selectedDate)}`
    : formatDateWithWeekday(state.selectedDate);
  els.selectedDateBadge.textContent = isToday ? 'сегодня' : 'история';
  els.selectedDateBadge.classList.toggle('date-badge--past', !isToday);
  els.funDateLabel.textContent = isToday ? 'сегодня' : formatDateShort(state.selectedDate);
}

function renderProfile() {
  const profile = state.profile.profile;
  const birthDate = profile.birthDate;
  const zodiac = state.profile.zodiac;
  const age = state.profile.age;
  const name = (profile.displayName || '').trim();

  els.greeting.textContent = greetingFor();
  els.heroName.textContent = name ? `, ${name}` : '';
  els.avatar.textContent = initials(name);
  els.heroDate.textContent = formatDateWithWeekday(state.today);

  if (!birthDate) {
    els.heroMessage.textContent =
      'Заполните профиль — и здесь появятся возраст, знак зодиака и более точная лента новостей.';
    els.profileHint.textContent = 'займёт меньше минуты';
  } else if (!profile.interests.length) {
    els.heroMessage.textContent =
      'Дата рождения сохранена. Осталось выбрать интересы — по ним мы будем собирать и объяснять новостную подборку.';
    els.profileHint.textContent = 'интересы можно изменить';
  } else {
    const labels = interestLabels(profile.interests);
    const preview = labels.slice(0, 3).join(', ');
    const suffix = labels.length > 3 ? ` и ещё ${labels.length - 3}` : '';
    els.heroMessage.textContent = `В фокусе — ${preview}${suffix}. Лента показывает, какие темы, оценки и свежесть повлияли на порядок.`;
    els.profileHint.textContent = 'профиль можно изменить в любой момент';
  }

  els.heroInterests.replaceChildren();
  if (profile.interests.length === 0) {
    const button = createElement('button', 'hero-interest hero-interest--empty', '＋ Выбрать интересы');
    button.type = 'button';
    button.dataset.action = 'open-interests';
    els.heroInterests.append(button);
  } else {
    for (const key of profile.interests) {
      const item = findCatalogItem(key);
      const chip = createElement('span', 'hero-interest');
      chip.append(
        createElement('span', '', item?.emoji ?? '•'),
        createElement('span', '', item?.label ?? key),
      );
      els.heroInterests.append(chip);
    }
  }

  if (age !== null && age !== undefined) {
    els.statAge.textContent = String(age);
    els.statAgeNote.textContent = `${pluralize(age, 'год', 'года', 'лет')} · ${formatDateShort(birthDate)}`;
  } else {
    els.statAge.textContent = '—';
    els.statAgeNote.textContent = 'укажите дату рождения';
  }

  if (zodiac) {
    els.statZodiac.textContent = zodiac.label;
    els.statZodiacSymbol.textContent = zodiac.symbol;
    els.statZodiacNote.textContent = zodiac.range;
  } else {
    els.statZodiac.textContent = '—';
    els.statZodiacSymbol.textContent = '';
    els.statZodiacNote.textContent = 'для гороскопа';
  }

  renderHeroHabitStats();
}

function renderHeroHabitStats() {
  const { done, total } = state.todaySummary;
  els.statHabits.textContent = `${done} / ${total}`;
  if (total === 0) {
    els.statHabitsNote.textContent = 'добавьте привычку';
  } else if (done === total) {
    els.statHabitsNote.textContent = 'всё отмечено';
  } else {
    els.statHabitsNote.textContent = 'сегодня';
  }
}

async function loadProfile() {
  const token = ++state.tokens.profile;
  state.loading.profile = true;
  try {
    const data = await api.getProfile();
    if (token !== state.tokens.profile) return;
    state.profile = data;
    state.catalog = Array.isArray(data.interests) && data.interests.length
      ? data.interests
      : FALLBACK_INTERESTS;
    state.profileError = null;
    state.today = data.today || todayISO();

    if (!isValidISODate(state.selectedDate) || state.selectedDate > state.today) {
      state.selectedDate = state.today;
    }
    state.monthCursor = monthCursorFor(state.selectedDate);
  } catch (error) {
    if (token !== state.tokens.profile) return;
    state.profileError = error;
    state.catalog = FALLBACK_INTERESTS;
    showToast(error.message, 'error');
  } finally {
    if (token === state.tokens.profile) {
      state.loading.profile = false;
      renderStaticDates();
      renderProfile();
      renderInterestOptions();
      updateProfilePreview();
    }
  }
}

function validateBirthDateClient(value) {
  if (!value) return 'Укажите дату рождения.';
  if (!isValidISODate(value)) return 'Введите реальную дату в формате ГГГГ-ММ-ДД.';
  if (value > state.today) return 'Дата рождения не может быть в будущем.';
  if (value < '1900-01-01') return 'Поддерживаются даты не раньше 1900 года.';
  const age = ageOn(value, state.today);
  if (age === null || age > 120) return 'Проверьте дату: возраст должен быть от 0 до 120 лет.';
  return null;
}

function updateProfilePreview() {
  const value = els.profileBirthDate.value.trim();
  if (!value) {
    els.profilePreview.textContent = 'Укажите дату — покажем возраст и знак.';
    return;
  }
  const error = validateBirthDateClient(value);
  if (error) {
    els.profilePreview.textContent = 'Проверьте дату рождения.';
    return;
  }
  const age = ageOn(value, state.today);
  const zodiac = zodiacFor(value);
  els.profilePreview.textContent = `Возраст: ${age} ${pluralize(age, 'год', 'года', 'лет')} · Знак: ${zodiac?.label ?? '—'}`;
}

function fillProfileForm() {
  const profile = state.profile.profile;
  els.profileName.value = profile.displayName || '';
  els.profileBirthDate.value = profile.birthDate || '';
  els.profileBirthDate.max = state.today;
  els.profileBirthError.textContent = '';
  els.profileInterestsError.textContent = '';
  els.profileBirthDate.classList.remove('is-invalid');
  els.profileForm.classList.remove('was-validated');
  els.profileSaveStatus.textContent = '';
  els.profileSaveStatus.classList.remove('is-error');
  updateProfilePreview();
}

function renderInterestOptions() {
  els.interestOptions.replaceChildren();
  const selected = new Set(state.profile.profile.interests ?? []);
  for (const item of state.catalog) {
    const label = createElement('label', 'interest-option');
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.name = 'interest';
    input.value = item.key;
    input.id = `interest-${item.key}`;
    input.checked = selected.has(item.key);

    const emoji = createElement('span', 'interest-emoji', item.emoji ?? '•');
    emoji.setAttribute('aria-hidden', 'true');
    const text = createElement('span', 'interest-text');
    text.append(
      createElement('span', 'interest-label', item.label ?? item.key),
      createElement('span', 'interest-hint', item.hint ?? ''),
    );
    const check = createElement('span', 'interest-check');
    check.append(icon('bi bi-check2'));

    label.append(input, emoji, text, check);
    els.interestOptions.append(label);
  }
}

async function saveProfile(event) {
  event.preventDefault();
  if (state.busy.profile) return;

  const birthDate = els.profileBirthDate.value.trim();
  const error = validateBirthDateClient(birthDate);
  els.profileBirthError.textContent = '';
  els.profileInterestsError.textContent = '';
  els.profileBirthDate.classList.remove('is-invalid');

  if (error) {
    els.profileBirthError.textContent = error;
    els.profileBirthDate.classList.add('is-invalid');
    els.profileBirthDate.focus();
    return;
  }

  const interests = $$('input[name="interest"]:checked', els.interestOptions).map(
    (input) => input.value,
  );
  const payload = {
    displayName: els.profileName.value.trim(),
    birthDate,
    interests,
  };

  state.busy.profile = true;
  busyButton(els.saveProfileBtn, true, 'Сохраняем…');
  els.profileSaveStatus.textContent = '';
  els.profileSaveStatus.classList.remove('is-error');

  try {
    const data = await api.saveProfile(payload);
    state.profile = data;
    state.today = data.today || state.today;
    state.catalog = Array.isArray(data.interests) && data.interests.length
      ? data.interests
      : state.catalog;
    state.adaptation = state.adaptation;
    state.visibleNews = NEWS_PAGE_SIZE;

    renderStaticDates();
    renderProfile();
    renderInterestOptions();
    updateProfilePreview();
    els.profileSaveStatus.textContent = 'Сохранено. Пересчитываем ленту…';
    showToast(data.message || 'Профиль сохранён.', 'success', 'Профиль');
    announce('Профиль сохранён, подборка новостей пересчитывается.');

    await Promise.all([
      loadNews({ silent: true }),
      loadEntertainment({ silent: true }),
    ]);

    window.setTimeout(() => settingsOffcanvas.hide(), 300);
  } catch (errorCaught) {
    if (errorCaught instanceof ApiError && errorCaught.details) {
      const details = errorCaught.details;
      if (details.birthDate) {
        els.profileBirthError.textContent = details.birthDate;
        els.profileBirthDate.classList.add('is-invalid');
        els.profileBirthDate.focus();
      }
      if (details.interests) {
        els.profileInterestsError.textContent = details.interests;
      }
    }
    els.profileSaveStatus.textContent = errorCaught.message;
    els.profileSaveStatus.classList.add('is-error');
    showToast(errorCaught.message, 'error');
  } finally {
    state.busy.profile = false;
    busyButton(els.saveProfileBtn, false);
  }
}

function openSettings(section = 'profile') {
  fillProfileForm();
  renderInterestOptions();
  if (state.adaptation || state.news?.meta?.adaptation) {
    renderAdaptationPanel(state.adaptation || state.news.meta.adaptation);
  } else {
    renderAdaptationPanel(null, { loading: true });
  }
  settingsOffcanvas.show();
  loadAdaptationPanel();

  const target = section === 'interests'
    ? els.interestOptions
    : section === 'adaptation'
      ? els.adaptationSection
      : section === 'data'
        ? els.resetAllBtn
        : els.profileForm;

  const scroll = () => {
    if (!target) return;
    target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  if (els.settingsCanvas.classList.contains('show')) {
    window.setTimeout(scroll, 120);
  } else {
    els.settingsCanvas.addEventListener('shown.bs.offcanvas', scroll, { once: true });
  }
}

/* ------------------------------------------------------------------ */
/* Calendar                                                            */
/* ------------------------------------------------------------------ */

function updateCalendarHeader() {
  const { year, month } = state.monthCursor;
  els.monthLabel.textContent = formatMonth(year, month - 1);
  const currentKey = state.today.slice(0, 7);
  els.nextMonthBtn.disabled = monthKey(state.monthCursor) >= currentKey;
  els.prevMonthBtn.disabled = year === 1900 && month === 1;
}

function renderCalendar() {
  updateCalendarHeader();
  const { year, month } = state.monthCursor;
  const expectedMonth = monthKey(state.monthCursor);
  const grid = els.calendarGrid;

  if (state.calendarError && !state.calendar) {
    grid.replaceChildren();
    const errorBox = createElement('div', 'calendar-error');
    errorBox.append(
      icon('bi bi-wifi-off'),
      createElement('p', '', 'Не удалось загрузить календарь.'),
    );
    const retry = createElement('button', 'button button--tiny button--soft', 'Повторить');
    retry.type = 'button';
    retry.dataset.action = 'retry-calendar';
    errorBox.append(retry);
    grid.append(errorBox);
    return;
  }

  if (!state.calendar || state.calendar.month !== expectedMonth) {
    grid.replaceChildren(createElement('div', 'calendar-loading'));
    return;
  }

  const dayMap = new Map(state.calendar.days.map((day) => [day.date, day]));
  const firstDate = new Date(year, month - 1, 1);
  const leading = (firstDate.getDay() + 6) % 7;
  const totalDays = new Date(year, month, 0).getDate();
  const fragment = document.createDocumentFragment();

  for (let index = 0; index < leading; index += 1) {
    const placeholder = createElement('span', 'calendar-day is-placeholder');
    placeholder.setAttribute('aria-hidden', 'true');
    fragment.append(placeholder);
  }

  for (let day = 1; day <= totalDays; day += 1) {
    const date = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const data = dayMap.get(date);
    const button = createElement('button', 'calendar-day', String(day));
    button.type = 'button';
    button.dataset.date = date;
    button.setAttribute('role', 'gridcell');
    button.setAttribute('aria-label', formatDateFull(date));

    if (date === state.today) {
      button.classList.add('is-today');
      button.setAttribute('aria-current', 'date');
    }
    if (date === state.selectedDate) {
      button.classList.add('is-selected');
      button.setAttribute('aria-selected', 'true');
    } else {
      button.setAttribute('aria-selected', 'false');
    }
    if (data?.done > 0) {
      button.classList.add('has-marks');
      if (data.done < data.total) button.classList.add('is-partial');
      button.setAttribute(
        'aria-label',
        `${formatDateFull(date)}, выполнено ${data.done} из ${data.total}`,
      );
    } else {
      button.setAttribute('aria-label', `${formatDateFull(date)}, нет отметок`);
    }
    if (date > state.today) {
      button.disabled = true;
      button.title = 'Будущий день';
    }
    fragment.append(button);
  }

  grid.replaceChildren(fragment);
}

async function loadCalendar({ silent = false } = {}) {
  const token = ++state.tokens.calendar;
  const requestedMonth = monthKey(state.monthCursor);
  state.loading.calendar = true;
  if (!silent) {
    state.calendar = null;
    state.calendarError = null;
    renderCalendar();
  }

  try {
    const data = await api.getCalendar(requestedMonth);
    if (token !== state.tokens.calendar || requestedMonth !== monthKey(state.monthCursor)) return;
    state.calendar = data;
    state.calendarError = null;
    renderCalendar();
  } catch (error) {
    if (token !== state.tokens.calendar) return;
    if (silent && state.calendar) {
      showToast(error.message, 'error');
    } else {
      state.calendarError = error;
      state.calendar = null;
      renderCalendar();
      showToast(error.message, 'error');
    }
  } finally {
    if (token === state.tokens.calendar) state.loading.calendar = false;
  }
}

async function selectDate(date) {
  if (!isValidISODate(date) || date > state.today) return;
  if (date === state.selectedDate) return;

  const nextCursor = monthCursorFor(date);
  const monthChanged = monthKey(nextCursor) !== monthKey(state.monthCursor);
  state.selectedDate = date;
  state.monthCursor = nextCursor;
  renderSelectedDateLabels();
  renderCalendar();
  announce(`Выбран день ${formatDateFull(date)}.`);

  const jobs = [loadHabits(), loadEntertainment()];
  if (monthChanged) jobs.push(loadCalendar());
  await Promise.allSettled(jobs);
}

async function changeMonth(delta) {
  const { year, month } = state.monthCursor;
  const target = new Date(year, month - 1 + delta, 1);
  const current = new Date(state.today.slice(0, 4), Number(state.today.slice(5, 7)) - 1, 1);
  if (target > current) return;

  state.monthCursor = { year: target.getFullYear(), month: target.getMonth() + 1 };
  const isCurrentMonth = monthKey(state.monthCursor) === state.today.slice(0, 7);
  state.selectedDate = isCurrentMonth
    ? state.today
    : `${state.monthCursor.year}-${String(state.monthCursor.month).padStart(2, '0')}-${String(lastDayOfMonth(state.monthCursor.year, state.monthCursor.month)).padStart(2, '0')}`;
  renderSelectedDateLabels();
  updateCalendarHeader();
  renderCalendar();
  announce(`Открыт ${formatMonth(state.monthCursor.year, state.monthCursor.month - 1)}.`);

  await Promise.allSettled([loadCalendar(), loadHabits(), loadEntertainment()]);
}

async function goToToday() {
  if (state.selectedDate === state.today && monthKey(state.monthCursor) === state.today.slice(0, 7)) {
    return;
  }
  state.selectedDate = state.today;
  state.monthCursor = monthCursorFor(state.today);
  renderSelectedDateLabels();
  renderCalendar();
  await Promise.allSettled([loadCalendar(), loadHabits(), loadEntertainment()]);
  announce('Открыт сегодняшний день.');
}

/* ------------------------------------------------------------------ */
/* Habits                                                              */
/* ------------------------------------------------------------------ */

function habitRowsSkeleton(count = 3) {
  const fragment = document.createDocumentFragment();
  for (let index = 0; index < count; index += 1) {
    const row = createElement('div', 'habit-row habit-row--skeleton');
    row.append(
      createElement('span', 'skeleton skeleton--circle'),
      createElement('span', 'skeleton skeleton--text'),
    );
    fragment.append(row);
  }
  return fragment;
}

function renderHabits() {
  const data = state.habits;
  const isToday = state.selectedDate === state.today;
  const profileReady = Boolean(state.profile.profile.birthDate);

  if (profileReady) {
    const total = data?.summary?.total ?? 0;
    const done = data?.summary?.done ?? 0;
    const ratio = total > 0 ? Math.round((done / total) * 100) : 0;

    els.habitSummary.textContent = total > 0 ? `${done} из ${total}` : '0 из 0';
    els.habitProgressNote.textContent = total === 0
      ? 'Добавьте первую привычку'
      : done === total
        ? 'Всё отмечено — отличный день'
        : `осталось ${total - done} ${pluralize(total - done, 'отметка', 'отметки', 'отметок')}`;
    els.habitProgressBar.style.width = `${ratio}%`;
    els.habitProgressTrack.setAttribute('aria-valuenow', String(ratio));
    els.habitProgressTrack.setAttribute(
      'aria-valuetext',
      total === 0 ? 'Нет привычек' : `Выполнено ${done} из ${total}`,
    );
  }

  els.habitsList.replaceChildren();
  els.habitsEmpty.hidden = true;
  els.openHistoryBtn.disabled = false;

  if (!data && !state.habitsError) {
    els.habitSummary.textContent = 'Загружаем…';
    els.habitProgressNote.textContent = 'Секунду';
    els.habitProgressBar.style.width = '0%';
    els.habitsList.append(habitRowsSkeleton());
    els.openHistoryBtn.disabled = true;
    return;
  }

  if (state.habitsError && !data) {
    els.habitSummary.textContent = 'Нет данных';
    els.habitProgressNote.textContent = 'Попробуйте ещё раз';
    els.habitProgressBar.style.width = '0%';
    const errorBox = createElement('div', 'habit-error');
    errorBox.append(
      icon('bi bi-exclamation-triangle'),
      createElement('span', '', 'Не удалось загрузить привычки.'),
    );
    const retry = createElement('button', 'button button--tiny button--quiet', 'Повторить');
    retry.type = 'button';
    retry.dataset.action = 'retry-habits';
    errorBox.append(retry);
    els.habitsList.append(errorBox);
    els.openHistoryBtn.disabled = true;
    return;
  }

  if (!data) return;

  if (data.habits.length === 0) {
    els.habitsEmpty.hidden = false;
    els.openHistoryBtn.disabled = true;
    return;
  }

  const fragment = document.createDocumentFragment();
  for (const habit of data.habits) {
    const row = createElement('div', `habit-row${habit.done ? ' is-done' : ''}`);
    row.dataset.habitId = String(habit.id);

    const check = createElement('button', 'habit-check');
    check.type = 'button';
    check.dataset.action = 'toggle-habit';
    check.dataset.habitId = String(habit.id);
    check.dataset.done = String(habit.done);
    check.setAttribute('aria-pressed', String(habit.done));
    check.setAttribute(
      'aria-label',
      `${habit.done ? 'Снять отметку' : 'Отметить'} «${habit.name}» за ${formatDateLong(state.selectedDate)}`,
    );
    check.append(icon('bi bi-check2'));

    const main = createElement('div', 'habit-main');
    const nameLine = createElement('div', 'habit-name-line');
    nameLine.append(createElement('span', 'habit-name', habit.name));
    if (habit.streak >= 2) {
      const streak = createElement('span', 'habit-streak');
      streak.append(icon('bi bi-fire'));
      streak.append(
        document.createTextNode(`${habit.streak} ${pluralize(habit.streak, 'день', 'дня', 'дней')}`),
      );
      nameLine.append(streak);
    }
    main.append(nameLine);

    const history = createElement('div', 'habit-history');
    const lastSeven = habit.history.slice(-7);
    for (const point of lastSeven) {
      const dot = createElement(
        'span',
        `history-dot${point.done ? ' is-done' : ''}${point.date === state.selectedDate ? ' is-selected' : ''}`,
      );
      dot.title = `${formatDateLong(point.date)}: ${point.done ? 'выполнено' : 'нет отметки'}`;
      history.append(dot);
    }
    main.append(history);

    const remove = createElement('button', 'habit-delete');
    remove.type = 'button';
    remove.dataset.action = 'delete-habit';
    remove.dataset.habitId = String(habit.id);
    remove.dataset.habitName = habit.name;
    remove.setAttribute('aria-label', `Удалить привычку «${habit.name}»`);
    remove.title = 'Удалить привычку';
    remove.append(icon('bi bi-trash3'));

    row.append(check, main, remove);
    fragment.append(row);
  }
  els.habitsList.append(fragment);
}

async function loadHabits({ silent = false } = {}) {
  const token = ++state.tokens.habits;
  const requestedDate = state.selectedDate;
  state.loading.habits = true;
  if (!silent) {
    state.habits = null;
    state.habitsError = null;
    renderHabits();
  }

  try {
    const data = await api.getHabits(requestedDate);
    if (token !== state.tokens.habits || requestedDate !== state.selectedDate) return;
    state.habits = data;
    state.habitsError = null;
    if (data.todaySummary) state.todaySummary = data.todaySummary;
    renderHabits();
    renderHeroHabitStats();
  } catch (error) {
    if (token !== state.tokens.habits) return;
    if (silent && state.habits) {
      showToast(error.message, 'error');
      return;
    }
    state.habits = null;
    state.habitsError = error;
    renderHabits();
    showToast(error.message, 'error');
  } finally {
    if (token === state.tokens.habits) state.loading.habits = false;
  }
}

async function toggleHabit(button) {
  const id = Number(button.dataset.habitId);
  const done = button.dataset.done !== 'true';
  const row = button.closest('.habit-row');
  if (!Number.isInteger(id) || !row) return;
  row.classList.add('is-busy');
  try {
    await api.toggleHabit(id, state.selectedDate, done);
    await Promise.all([
      loadHabits({ silent: true }),
      loadCalendar({ silent: true }),
    ]);
    announce(
      done
        ? `Привычка отмечена за ${formatDateLong(state.selectedDate)}.`
        : `Отметка снята за ${formatDateLong(state.selectedDate)}.`,
    );
  } catch (error) {
    row.classList.remove('is-busy');
    showToast(error.message, 'error');
  }
}

async function deleteHabit(id, name) {
  const ok = await askConfirm({
    title: 'Удалить привычку?',
    text: `«${name}» и вся её история отметок будут удалены без возможности восстановления.`,
    confirmLabel: 'Удалить',
  });
  if (!ok) return;
  try {
    await api.deleteHabit(id);
    await Promise.all([
      loadHabits({ silent: true }),
      loadCalendar({ silent: true }),
    ]);
    showToast('Привычка удалена.', 'success');
    announce(`Привычка «${name}» удалена.`);
  } catch (error) {
    showToast(error.message, 'error');
  }
}

function openHabitModal() {
  els.habitForm.reset();
  els.habitNameError.textContent = '';
  els.habitName.classList.remove('is-invalid');
  state.selectedColor = HABIT_COLORS[0];
  renderColorOptions();
  habitModal.show();
  window.setTimeout(() => els.habitName.focus(), 250);
}

function renderColorOptions() {
  els.colorOptions.replaceChildren();
  for (const color of HABIT_COLORS) {
    const button = createElement('button', 'color-swatch');
    button.type = 'button';
    button.style.setProperty('--swatch', color);
    button.dataset.color = color;
    button.setAttribute('aria-label', `Цвет ${color}`);
    button.setAttribute('aria-pressed', String(color === state.selectedColor));
    button.classList.toggle('is-selected', color === state.selectedColor);
    els.colorOptions.append(button);
  }
}

async function createHabitFromForm(event) {
  event.preventDefault();
  if (state.busy.habit) return;
  const name = els.habitName.value.trim();
  els.habitNameError.textContent = '';
  els.habitName.classList.remove('is-invalid');

  if (name.length < 2) {
    els.habitNameError.textContent = 'Название должно быть не короче 2 символов.';
    els.habitName.classList.add('is-invalid');
    els.habitName.focus();
    return;
  }

  state.busy.habit = true;
  busyButton(els.saveHabitBtn, true, 'Добавляем…');
  try {
    await api.addHabit({ name, color: state.selectedColor });
    habitModal.hide();
    await Promise.all([
      loadHabits({ silent: true }),
      loadCalendar({ silent: true }),
    ]);
    showToast(`Привычка «${name}» добавлена.`, 'success');
    announce(`Привычка «${name}» добавлена.`);
  } catch (error) {
    const detail = error.details?.name;
    els.habitNameError.textContent = detail || error.message;
    els.habitName.classList.add('is-invalid');
    showToast(detail || error.message, 'error');
  } finally {
    state.busy.habit = false;
    busyButton(els.saveHabitBtn, false);
  }
}

async function openHistory() {
  if (!state.habits) {
    await loadHabits({ silent: true });
  }
  const habits = state.habits?.habits ?? [];
  els.historyBody.replaceChildren();
  if (habits.length === 0) {
    els.historyBody.append(
      createElement('div', 'history-empty', 'Пока нет привычек — история появится после первого добавления.'),
    );
    els.historySubtitle.textContent = 'нет данных';
    historyModal.show();
    return;
  }

  const history = habits[0].history;
  els.historySubtitle.textContent = `${formatDateLong(history[0].date)} — ${formatDateLong(history[history.length - 1].date)}`;

  const table = createElement('div', 'history-table');
  for (const habit of habits) {
    const row = createElement('div', 'history-row');
    row.append(createElement('span', 'history-name', habit.name));
    for (const point of habit.history) {
      const cell = createElement(
        'span',
        `history-cell${point.done ? ' is-done' : ''}${point.date === state.today ? ' is-today' : ''}`,
      );
      cell.title = `${formatDateLong(point.date)}: ${point.done ? 'выполнено' : 'нет отметки'}`;
      row.append(cell);
    }
    table.append(row);
  }
  els.historyBody.append(table);
  historyModal.show();
}

/* ------------------------------------------------------------------ */
/* Entertainment                                                       */
/* ------------------------------------------------------------------ */

function renderEntertainment() {
  const data = state.entertainment;
  if (!data) return;

  const isToday = state.selectedDate === state.today;
  els.funDateLabel.textContent = isToday ? 'сегодня' : formatDateShort(state.selectedDate);
  els.horoscopeDate.textContent = `Гороскоп на ${formatDateLong(state.selectedDate)}`;
  els.setupTag.textContent = data.setup?.tag ?? 'фокус дня';
  els.setupText.textContent = data.setup?.text ?? '—';

  if (data.zodiac && data.horoscope) {
    els.horoscopeBlock.hidden = false;
    els.horoscopeEmpty.hidden = true;
    els.zodiacBadge.textContent = data.zodiac.symbol ?? '✧';
    els.zodiacName.textContent = data.zodiac.label;
    els.horoscopeElement.textContent = `· ${data.horoscope.element || data.zodiac.element || ''}`;
    els.horoscopeText.textContent = data.horoscope.text;

    els.horoscopeMeta.replaceChildren();
    const colorChip = createElement(
      'span',
      'meta-chip',
      `Цвет: ${data.horoscope.lucky?.color ?? '—'}`,
    );
    const numberChip = createElement(
      'span',
      'meta-chip',
      `Число: ${data.horoscope.lucky?.number ?? '—'}`,
    );
    const energyChip = createElement('span', 'meta-chip');
    energyChip.append(document.createTextNode('Энергия '));
    const dots = createElement('span', 'energy-dots');
    for (let index = 1; index <= 5; index += 1) {
      dots.append(createElement('span', `energy-dot${index <= (data.horoscope.energy ?? 0) ? ' is-on' : ''}`));
    }
    energyChip.append(dots);
    els.horoscopeMeta.append(colorChip, numberChip, energyChip);
  } else {
    els.horoscopeBlock.hidden = true;
    els.horoscopeEmpty.hidden = false;
    els.zodiacBadge.textContent = '✧';
    els.horoscopeMeta.replaceChildren();
  }

  renderTarot();
  renderDice();
  els.funDisclaimer.textContent = data.disclaimer ?? els.funDisclaimer.textContent;
}

function renderTarot({ animate = false } = {}) {
  const tarot = state.entertainment?.tarot;
  const card = tarot?.card;
  els.drawTarotBtn.hidden = Boolean(card);
  els.tarotRule.textContent = tarot?.rule
    ?? 'Одна карта на календарный день. Повторное открытие показывает ту же карту.';

  if (!card) {
    els.tarotCard.classList.remove('flipped');
    els.tarotStatus.textContent = 'на сегодня';
    els.tarotMeaning.textContent =
      'Нажмите на кнопку — карта появится только после вашего действия.';
    els.tarotKeywords.replaceChildren();
    els.tarotNumeral.textContent = '';
    els.tarotSymbol.textContent = '✦';
    els.tarotSymbol.classList.remove('is-reversed');
    els.tarotName.textContent = 'Карта';
    els.tarotOrientation.textContent = '';
    els.tarotFront.style.removeProperty('--card-a');
    els.tarotFront.style.removeProperty('--card-b');
    return;
  }

  els.tarotStatus.textContent = tarot.drawnAt
    ? `открыта в ${formatTime(tarot.drawnAt)}`
    : 'на сегодня';
  els.tarotNumeral.textContent = card.numeral;
  els.tarotSymbol.textContent = card.symbol;
  els.tarotSymbol.classList.toggle('is-reversed', Boolean(card.reversed));
  els.tarotName.textContent = card.name;
  els.tarotOrientation.textContent = card.reversed ? 'перевёрнутая' : 'прямая';
  els.tarotMeaning.textContent = card.meaning;
  els.tarotFront.style.setProperty('--card-a', card.gradient?.[0] ?? '#2f6f5e');
  els.tarotFront.style.setProperty('--card-b', card.gradient?.[1] ?? '#d9b45b');
  els.tarotKeywords.replaceChildren();
  for (const keyword of card.keywords ?? []) {
    els.tarotKeywords.append(createElement('span', 'tag', keyword));
  }

  if (animate) {
    els.tarotCard.classList.remove('flipped');
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => els.tarotCard.classList.add('flipped'));
    });
  } else {
    els.tarotCard.classList.add('flipped');
  }
}

function renderDice() {
  const dice = state.entertainment?.dice;
  if (!dice) return;
  const rolls = dice.rolls ?? [];
  const last = rolls[rolls.length - 1];
  const value = last?.value ?? 0;

  els.diceDie.dataset.value = String(value);
  els.diceDie.setAttribute(
    'aria-label',
    value ? `Кубик: ${value}` : 'Кубик ещё не брошен',
  );
  els.diceResult.textContent = value ? String(value) : '—';
  els.diceHint.textContent = last
    ? `последний бросок · ${formatTime(last.createdAt)}`
    : 'Результат появится после броска';
  els.diceCounter.textContent = dice.remaining > 0
    ? `осталось ${dice.remaining} из ${dice.max}`
    : 'броски на сегодня';
  els.diceHistory.replaceChildren();
  for (const roll of rolls) {
    const chip = createElement('span', 'dice-history-chip', String(roll.value));
    chip.title = `Бросок в ${formatTime(roll.createdAt)}`;
    els.diceHistory.append(chip);
  }
  els.rollDiceBtn.disabled = state.busy.dice || dice.remaining <= 0;
  els.rollDiceBtn.title = dice.remaining <= 0
    ? 'Новые броски будут доступны завтра'
    : 'Бросить кубик';
  els.diceRule.textContent = dice.rule
    ?? 'До трёх бросков в календарный день. Счётчик обнулится завтра.';
}

async function loadEntertainment({ silent = false } = {}) {
  const token = ++state.tokens.entertainment;
  const requestedDate = state.selectedDate;
  state.loading.entertainment = true;
  if (!silent) {
    state.entertainment = null;
    state.entertainmentError = null;
    els.funLoading.hidden = false;
    els.funBody.hidden = true;
    els.funError.hidden = true;
  }

  try {
    const data = await api.getEntertainment(requestedDate);
    if (token !== state.tokens.entertainment || requestedDate !== state.selectedDate) return;
    state.entertainment = data;
    state.entertainmentError = null;
    els.funLoading.hidden = true;
    els.funBody.hidden = false;
    els.funError.hidden = true;
    renderEntertainment();
  } catch (error) {
    if (token !== state.tokens.entertainment) return;
    state.entertainmentError = error;
    els.funLoading.hidden = true;
    if (state.entertainment) {
      showToast(error.message, 'error');
    } else {
      els.funBody.hidden = true;
      els.funError.hidden = false;
      showToast(error.message, 'error');
    }
  } finally {
    if (token === state.tokens.entertainment) state.loading.entertainment = false;
  }
}

async function drawTarotAction() {
  if (state.busy.tarot) return;
  state.busy.tarot = true;
  busyButton(els.drawTarotBtn, true, 'Открываем…');
  try {
    const result = await api.drawTarot();
    if (!state.entertainment) state.entertainment = {};
    state.entertainment.tarot = {
      card: result.card,
      drawnAt: result.drawnAt,
      available: true,
      rule: result.rule,
    };
    renderTarot({ animate: true });
    announce(`Карта дня: ${result.card.name}, ${result.card.reversed ? 'перевёрнутая' : 'прямая'}.`);
  } catch (error) {
    showToast(error.message, 'error');
  } finally {
    state.busy.tarot = false;
    busyButton(els.drawTarotBtn, false);
    if (state.entertainment?.tarot?.card) els.drawTarotBtn.hidden = true;
  }
}

async function rollDiceAction() {
  const dice = state.entertainment?.dice;
  if (state.busy.dice || !dice || dice.remaining <= 0) return;
  state.busy.dice = true;
  els.rollDiceBtn.disabled = true;
  els.diceDie.classList.remove('is-rolling');
  void els.diceDie.offsetWidth;
  els.diceDie.classList.add('is-rolling');

  try {
    const [result] = await Promise.all([api.rollDice(), delay(620)]);
    if (!state.entertainment) state.entertainment = {};
    state.entertainment.dice = {
      rolls: result.rolls,
      remaining: result.remaining,
      max: result.max,
      rule: result.rule ?? dice.rule,
    };
    renderDice();
    announce(
      `Кубик: ${result.value}. ${result.remaining > 0 ? `Осталось ${result.remaining} ${pluralize(result.remaining, 'бросок', 'броска', 'бросков')}.` : 'Броски на сегодня закончились.'}`,
    );
    showToast(`Выпало ${result.value}.`, 'success', 'Кубик');
  } catch (error) {
    if (error instanceof ApiError && error.code === 'DICE_LIMIT' && error.details) {
      state.entertainment.dice = {
        ...dice,
        rolls: error.details.rolls ?? dice.rolls,
        remaining: error.details.remaining ?? 0,
        max: error.details.max ?? dice.max,
      };
      renderDice();
    }
    showToast(error.message, 'error');
  } finally {
    state.busy.dice = false;
    els.diceDie.classList.remove('is-rolling');
    renderDice();
  }
}

/* ------------------------------------------------------------------ */
/* News                                                                */
/* ------------------------------------------------------------------ */

function modeLabel(mode) {
  return {
    live: 'live',
    mixed: 'частично',
    stale: 'кеш',
    demo: 'демо',
    loading: '…',
    error: 'ошибка',
  }[mode] ?? mode;
}

function renderFeedContext() {
  const interests = state.profile.profile.interests ?? [];
  const adaptation = state.news?.meta?.adaptation;
  if (interests.length === 0) {
    els.feedContextText.textContent =
      'Показываем общую повестку. Выберите интересы, чтобы изменить порядок.';
    return;
  }
  const labels = interestLabels(interests);
  const base = `В основе: ${labels.join(' · ')}`;
  if (adaptation?.totalVotes > 0) {
    const votes = adaptation.totalVotes;
    els.feedContextText.textContent = `${base} · адаптация: ${votes} ${pluralize(votes, 'оценка', 'оценки', 'оценок')}`;
  } else {
    els.feedContextText.textContent = `${base} · адаптация начнётся после первых оценок`;
  }
}

function makeNotice({ type = 'info', title, text, details, retry = false }) {
  const notice = createElement('div', `notice notice--${type}`);
  notice.append(icon(
    type === 'demo' || type === 'error'
      ? 'bi bi-exclamation-triangle'
      : type === 'warning'
        ? 'bi bi-info-circle'
        : 'bi bi-info-circle',
  ));
  const copy = createElement('div');
  if (title) copy.append(createElement('strong', '', title));
  if (text) copy.append(createElement('div', '', text));
  if (details) copy.append(createElement('div', 'notice-details', details));
  notice.append(copy);
  if (retry) {
    const button = createElement('button', 'button button--tiny button--soft', 'Повторить');
    button.type = 'button';
    button.dataset.action = 'refresh-news';
    notice.append(button);
  }
  return notice;
}

function renderNewsNotices() {
  els.newsNotices.replaceChildren();
  if (state.newsError && !state.news) {
    els.newsNotices.append(
      makeNotice({
        type: 'error',
        title: 'Лента недоступна',
        text: state.newsError.message,
        retry: true,
      }),
    );
    return;
  }

  const meta = state.news?.meta;
  if (!meta) return;
  const failures = (meta.sourceStatus ?? []).filter((source) => source.status === 'error');
  const details = failures.length
    ? failures.map((source) => `${source.name}: ${source.error ?? 'недоступен'}`).join(' · ')
    : '';

  if (meta.mode === 'demo') {
    els.newsNotices.append(
      makeNotice({
        type: 'demo',
        title: 'Это демонстрационные материалы',
        text: 'Источники новостей недоступны. Показанные карточки вымышлены, помечены [ДЕМО] и не являются реальными новостями.',
        details,
        retry: true,
      }),
    );
  } else if (meta.mode === 'stale') {
    els.newsNotices.append(
      makeNotice({
        type: 'warning',
        title: 'Не удалось обновить источники',
        text: 'Показаны последние загруженные материалы, они могли устареть.',
        details,
        retry: true,
      }),
    );
  } else if (failures.length > 0) {
    els.newsNotices.append(
      makeNotice({
        type: 'warning',
        title: 'Часть источников недоступна',
        text: 'Остальные источники загрузились нормально — подборка собрана из доступных материалов.',
        details,
        retry: true,
      }),
    );
  }
}

function renderNewsEmptyWithError(error) {
  els.newsEmpty.hidden = false;
  els.newsList.replaceChildren();
  const title = els.newsEmpty.querySelector('h3');
  const text = els.newsEmpty.querySelector('p');
  const button = els.newsEmpty.querySelector('button');
  if (error) {
    title.textContent = 'Новости не загрузились';
    text.textContent = error.message;
    button.textContent = 'Попробовать снова';
  } else {
    title.textContent = 'Лента пока пуста';
    text.textContent = 'Источники ответили, но не прислали материалов. Попробуйте обновить подборку.';
    button.textContent = 'Обновить';
  }
}

function renderNews() {
  if (!state.news) {
    els.newsSkeleton.hidden = state.newsError ? true : false;
    els.newsList.replaceChildren();
    els.newsNotices.replaceChildren();
    els.loadMoreNews.hidden = true;
    els.newsUpdated.textContent = '';
    els.feedMode.textContent = state.newsError ? 'ошибка' : '…';
    els.feedMode.dataset.mode = state.newsError ? 'demo' : 'loading';
    renderFeedContext();
    if (state.newsError) {
      renderNewsEmptyWithError(state.newsError);
      setHeaderStatus('demo', 'Ошибка ленты');
    } else {
      els.newsEmpty.hidden = true;
      setHeaderStatus('loading', 'Загрузка ленты');
    }
    renderNewsNotices();
    return;
  }

  const meta = state.news.meta;
  const articles = state.news.articles;
  els.newsSkeleton.hidden = true;
  els.newsEmpty.hidden = articles.length > 0;
  els.newsList.replaceChildren();
  els.feedMode.textContent = modeLabel(meta.mode);
  els.feedMode.dataset.mode = meta.mode;
  setHeaderStatus(meta.mode, {
    live: 'Лента live',
    mixed: 'Часть источников',
    stale: 'Лента из кеша',
    demo: 'Демо-режим',
  }[meta.mode] ?? 'Лента');
  renderFeedContext();
  renderNewsNotices();

  if (articles.length === 0) {
    renderNewsEmptyWithError(null);
  } else {
    const fragment = document.createDocumentFragment();
    for (const article of articles.slice(0, state.visibleNews)) {
      fragment.append(renderNewsCard(article));
    }
    els.newsList.append(fragment);
  }

  const remaining = Math.max(0, articles.length - state.visibleNews);
  els.loadMoreNews.hidden = remaining <= 0;
  els.loadMoreNews.textContent = remaining > 0
    ? `Показать ещё (${remaining})`
    : 'Показать ещё';

  const sourceSummary = meta.sourceSummary ?? { ok: 0, total: 0 };
  const cachedLabel = meta.cached ? ' · из кеша' : '';
  els.newsUpdated.textContent = `Обновлено ${relativeTime(meta.fetchedAt)} · источники ${sourceSummary.ok}/${sourceSummary.total}${cachedLabel}`;
}

function renderNewsCard(article) {
  const card = createElement('article', 'news-card');
  if (article.isDemo) card.classList.add('news-card--demo');
  if (article.vote === 1) card.classList.add('news-card--voted-up');
  if (article.vote === -1) card.classList.add('news-card--voted-down');
  card.dataset.articleId = article.id;

  const meta = createElement('div', 'news-meta');
  meta.append(createElement('span', 'news-rank', `#${String(article.rank).padStart(2, '0')}`));
  meta.append(createElement('span', 'news-source', article.source));
  meta.append(createElement('span', 'news-meta-sep', '·'));
  const time = createElement('time', '', relativeTime(article.publishedAt));
  time.dateTime = article.publishedAt;
  time.title = new Intl.DateTimeFormat('ru-RU', {
    dateStyle: 'long',
    timeStyle: 'short',
  }).format(new Date(article.publishedAt));
  meta.append(time);
  if (article.isDemo) meta.append(createElement('span', 'news-demo-badge', 'демо'));
  card.append(meta);

  const title = createElement('h3', 'news-title');
  const safeLink = /^https?:\/\//i.test(article.link ?? '') ? article.link : null;
  if (safeLink) {
    const anchor = createElement('a', '', article.title);
    anchor.href = safeLink;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    title.append(anchor);
  } else {
    const plain = createElement('span', 'news-title--plain', article.title);
    title.append(plain);
  }
  card.append(title);

  if (article.summary) {
    card.append(createElement('p', 'news-summary', article.summary));
  }

  const bottom = createElement('div', 'news-bottom');
  const tagRow = createElement('div', 'tag-row');
  for (const topic of article.topics ?? []) {
    const item = findCatalogItem(topic);
    const isInterest = state.profile.profile.interests.includes(topic);
    const tag = createElement('span', `tag${isInterest ? ' tag--interest' : ''}`, item?.label ?? topic);
    tagRow.append(tag);
  }
  bottom.append(tagRow);

  const actions = createElement('div', 'news-actions');
  const whyButton = createElement('button', 'why-button');
  whyButton.type = 'button';
  whyButton.dataset.action = 'why';
  whyButton.setAttribute('aria-expanded', 'false');
  whyButton.setAttribute('aria-controls', `why-${article.id}`);
  whyButton.append(
    document.createTextNode('Почему'),
    icon('bi bi-chevron-down'),
  );
  actions.append(whyButton);

  const up = createElement('button', 'vote-button');
  up.type = 'button';
  up.dataset.action = 'vote';
  up.dataset.articleId = article.id;
  up.dataset.vote = '1';
  up.title = 'Интересно — поднять тему в ленте';
  up.setAttribute('aria-label', `Отметить «${article.title}» как интересное`);
  up.setAttribute('aria-pressed', String(article.vote === 1));
  up.classList.toggle('is-active', article.vote === 1);
  up.append(icon('bi bi-hand-thumbs-up'));

  const down = createElement('button', 'vote-button');
  down.type = 'button';
  down.dataset.action = 'vote';
  down.dataset.articleId = article.id;
  down.dataset.vote = '-1';
  down.title = 'Не интересно — опустить тему в ленте';
  down.setAttribute('aria-label', `Отметить «${article.title}» как не интересное`);
  down.setAttribute('aria-pressed', String(article.vote === -1));
  down.classList.toggle('is-active', article.vote === -1);
  down.append(icon('bi bi-hand-thumbs-down'));

  actions.append(up, down);
  bottom.append(actions);
  card.append(bottom);

  const whyPanel = createElement('div', 'why-panel');
  whyPanel.id = `why-${article.id}`;
  whyPanel.hidden = true;
  whyPanel.append(createElement('p', 'why-title', 'Что повлияло на позицию'));
  const list = createElement('ul', 'reason-list');
  for (const reason of article.reasons ?? []) {
    const item = createElement('li', 'reason-item');
    const deltaClass = reason.type === 'interest'
      ? 'interest'
      : reason.type === 'positive'
        ? 'positive'
        : reason.type === 'negative'
          ? 'negative'
          : reason.type === 'recency'
            ? 'recency'
            : 'neutral';
    const deltaText = reason.delta === 0
      ? '—'
      : `${reason.delta > 0 ? '+' : ''}${reason.delta}`;
    item.append(
      createElement('span', `reason-delta reason-delta--${deltaClass}`, deltaText),
      createElement('span', '', reason.text),
    );
    list.append(item);
  }
  whyPanel.append(list);
  card.append(whyPanel);

  return card;
}

async function loadNews({ force = false, silent = false } = {}) {
  const token = ++state.tokens.news;
  state.loading.news = true;
  state.newsError = null;
  els.refreshNewsBtn.classList.add('is-loading');
  els.refreshNewsBtn.disabled = true;
  if (!state.news) {
    els.newsSkeleton.hidden = false;
    els.newsEmpty.hidden = true;
  }
  if (!silent) renderNewsNotices();

  try {
    const feed = await api.getNews({ force });
    if (token !== state.tokens.news) return;
    state.news = feed;
    state.newsError = null;
    state.adaptation = feed.meta.adaptation;
    state.visibleNews = Math.min(
      Math.max(state.visibleNews || NEWS_PAGE_SIZE, NEWS_PAGE_SIZE),
      feed.articles.length || NEWS_PAGE_SIZE,
    );
    if (force) state.visibleNews = Math.min(NEWS_PAGE_SIZE, feed.articles.length || NEWS_PAGE_SIZE);
    renderNews();
    renderAdaptationPanelIfPossible();
    if (force) {
      if (feed.meta.mode === 'live' || feed.meta.mode === 'mixed') {
        showToast(
          `Лента обновлена: ${feed.meta.sourceSummary.ok} из ${feed.meta.sourceSummary.total} источников ответили.`,
          'success',
          'Новости',
        );
      } else if (feed.meta.mode === 'stale') {
        showToast(
          'Источники недоступны — показан последний загруженный кеш.',
          'error',
        );
      } else {
        showToast('Источники недоступны — показаны демонстрационные материалы.', 'error');
      }
    }
  } catch (error) {
    if (token !== state.tokens.news) return;
    state.newsError = error;
    if (state.news) {
      renderNews();
      showToast(error.message, 'error');
    } else {
      renderNews();
      showToast(error.message, 'error');
    }
  } finally {
    if (token === state.tokens.news) {
      state.loading.news = false;
      els.refreshNewsBtn.classList.remove('is-loading');
      els.refreshNewsBtn.disabled = false;
      els.newsSkeleton.hidden = true;
    }
  }
}

async function voteNews(button) {
  const articleId = button.dataset.articleId;
  const vote = Number(button.dataset.vote);
  const article = state.news?.articles.find((item) => item.id === articleId);
  if (!article || !Number.isInteger(vote)) return;
  const nextVote = article.vote === vote ? 0 : vote;

  const actions = button.closest('.news-actions');
  if (actions) {
    for (const item of $$('.vote-button', actions)) item.disabled = true;
  }

  try {
    const result = await api.voteNews(articleId, nextVote);
    state.news = result.feed;
    state.adaptation = result.feed.meta.adaptation;
    renderNews();
    renderAdaptationPanelIfPossible();
    if (nextVote === 1) {
      showToast('Отметили «интересно». Лента пересчитана.', 'success');
      announce('Оценка «интересно» сохранена. Лента пересчитана.');
    } else if (nextVote === -1) {
      showToast('Отметили «не интересно». Лента пересчитана.', 'success');
      announce('Оценка «не интересно» сохранена. Лента пересчитана.');
    } else {
      showToast('Оценка снята. Лента пересчитана.', 'success');
      announce('Оценка снята. Лента пересчитана.');
    }
  } catch (error) {
    if (actions) {
      for (const item of $$('.vote-button', actions)) item.disabled = false;
    }
    showToast(error.message, 'error');
  }
}

/* ------------------------------------------------------------------ */
/* Adaptation panel                                                    */
/* ------------------------------------------------------------------ */

function renderAdaptationPanelIfPossible() {
  const adaptation = state.adaptation || state.news?.meta?.adaptation;
  if (adaptation && els.settingsCanvas.classList.contains('show')) {
    renderAdaptationPanel(adaptation);
  }
}

function adaptationChip(text, type = 'neutral') {
  return createElement('span', `adaptation-chip adaptation-chip--${type}`, text);
}

function renderAdaptationPanel(adaptation, { loading = false, error = null } = {}) {
  const panel = els.adaptationPanel;
  panel.replaceChildren();
  els.resetAdaptationBtn.disabled = true;

  if (loading) {
    panel.append(createElement('div', 'mini-loader'));
    return;
  }

  if (error || !adaptation) {
    panel.append(
      createElement(
        'div',
        'adaptation-empty',
        error ? `Не удалось загрузить адаптацию: ${error.message}` : 'Нет данных об адаптации.',
      ),
    );
    return;
  }

  if (!adaptation.totalVotes) {
    const empty = createElement('div', 'adaptation-empty');
    empty.append(icon('bi bi-sliders'));
    const copy = createElement('div');
    copy.append(
      createElement('strong', '', 'Пока нет оценок'),
      createElement(
        'p',
        '',
        'Отмечайте новости «интересно» или «не интересно» — здесь появятся веса тем и источников, которые меняют порядок ленты.',
      ),
    );
    empty.append(copy);
    panel.append(empty);

    if (adaptation.interests?.length) {
      const summary = createElement('div', 'adaptation-summary');
      for (const interest of adaptation.interests) {
        summary.append(
          adaptationChip(`${interest.emoji} ${interest.label} · интерес`, 'neutral'),
        );
      }
      panel.append(summary);
    }
    const note = createElement(
      'p',
      'adaptation-note',
      `Стартовые веса: совпадение с интересом +${adaptation.ranking?.interestPrimary ?? 30}, свежесть до +${adaptation.ranking?.recencyMax ?? 24}. Сброс не нужен: оценок ещё нет.`,
    );
    panel.append(note);
    return;
  }

  els.resetAdaptationBtn.disabled = false;
  const summary = createElement('div', 'adaptation-summary');
  summary.append(
    adaptationChip(
      `${adaptation.totalVotes} ${pluralize(adaptation.totalVotes, 'оценка', 'оценки', 'оценок')}`,
      'neutral',
    ),
  );
  const positiveTopic = adaptation.topics.find((topic) => topic.effect > 0);
  const negativeTopic = adaptation.topics.find((topic) => topic.effect < 0);
  if (positiveTopic) {
    summary.append(
      adaptationChip(`${positiveTopic.emoji} ${positiveTopic.label} +${positiveTopic.effect}`, 'positive'),
    );
  }
  if (negativeTopic) {
    summary.append(
      adaptationChip(`${negativeTopic.emoji} ${negativeTopic.label} ${negativeTopic.effect}`, 'negative'),
    );
  }
  panel.append(summary);

  if (adaptation.topics.length > 0) {
    const group = createElement('div', 'adaptation-group');
    group.append(createElement('p', 'adaptation-group-title', 'Темы'));
    const topicCap = adaptation.ranking?.topicCap ?? 36;
    for (const topic of adaptation.topics) {
      group.append(adaptationRow(topic, topicCap, `${topic.emoji ?? '•'} ${topic.label}`));
    }
    panel.append(group);
  }

  if (adaptation.sources.length > 0) {
    const group = createElement('div', 'adaptation-group');
    group.append(createElement('p', 'adaptation-group-title', 'Источники'));
    const sourceCap = adaptation.ranking?.sourceCap ?? 18;
    for (const source of adaptation.sources) {
      group.append(adaptationRow(source, sourceCap, source.label));
    }
    panel.append(group);
  }

  const note = createElement(
    'p',
    'adaptation-note',
    `Оценка материала влияет на все его темы и на источник. Вес темы ограничен ±${adaptation.ranking?.topicCap ?? 36}, источника — ±${adaptation.ranking?.sourceCap ?? 18}. Сброс удаляет только оценки, интересы остаются.`,
  );
  panel.append(note);
}

function adaptationRow(item, cap, label) {
  const row = createElement('div', 'adaptation-row');
  row.append(createElement('span', 'adaptation-label', label));
  const bar = createElement('span', 'adaptation-bar');
  const fill = createElement('span');
  const width = Math.min(50, (Math.abs(item.effect) / cap) * 50);
  if (item.effect >= 0) {
    fill.style.left = '50%';
    fill.style.width = `${width}%`;
  } else {
    fill.style.right = '50%';
    fill.style.left = 'auto';
    fill.style.width = `${width}%`;
    fill.classList.add('is-negative');
  }
  bar.append(fill);
  const effect = createElement(
    'span',
    `adaptation-effect${item.effect > 0 ? ' is-positive' : item.effect < 0 ? ' is-negative' : ''}`,
    item.effect === 0 ? '—' : `${item.effect > 0 ? '+' : ''}${item.effect}`,
  );
  row.append(bar, effect);
  row.title = `${item.likes ?? 0} «интересно», ${item.dislikes ?? 0} «не интересно»`;
  return row;
}

async function loadAdaptationPanel() {
  const token = ++state.tokens.adaptation;
  if (!state.adaptation && !state.news?.meta?.adaptation) {
    renderAdaptationPanel(null, { loading: true });
  }
  try {
    const data = await api.getAdaptation();
    if (token !== state.tokens.adaptation) return;
    state.adaptation = data;
    renderAdaptationPanel(data);
  } catch (error) {
    if (token !== state.tokens.adaptation) return;
    const fallback = state.adaptation || state.news?.meta?.adaptation;
    if (fallback) renderAdaptationPanel(fallback);
    else renderAdaptationPanel(null, { error });
  }
}

async function resetAdaptation() {
  if (state.busy.settingsReset) return;
  const adaptation = state.adaptation || state.news?.meta?.adaptation;
  if (!adaptation?.totalVotes) {
    showToast('Пока нет оценок, которые можно сбросить.', 'info');
    return;
  }
  const ok = await askConfirm({
    title: 'Сбросить адаптацию?',
    text: `Будут удалены ${adaptation.totalVotes} ${pluralize(adaptation.totalVotes, 'оценка', 'оценки', 'оценок')} «интересно / не интересно». Интересы профиля останутся, порядок ленты вернётся к базовому.`,
    confirmLabel: 'Сбросить оценки',
    confirmClass: 'button--danger',
  });
  if (!ok) return;

  state.busy.settingsReset = true;
  els.resetAdaptationBtn.disabled = true;
  try {
    const result = await api.resetAdaptation();
    state.news = result.feed;
    state.adaptation = result.feed.meta.adaptation;
    renderNews();
    renderAdaptationPanel(state.adaptation);
    showToast(
      `Адаптация сброшена. Удалено ${result.removed} ${pluralize(result.removed, 'оценка', 'оценки', 'оценок')}.`,
      'success',
      'Адаптация',
    );
    announce('Адаптация ленты сброшена. Интересы профиля сохранены.');
  } catch (error) {
    showToast(error.message, 'error');
  } finally {
    state.busy.settingsReset = false;
    els.resetAdaptationBtn.disabled = !(state.adaptation?.totalVotes > 0);
  }
}

async function resetEverything() {
  const ok = await askConfirm({
    title: 'Сбросить все данные?',
    text: 'Будут удалены профиль, дата рождения, интересы, привычки, история отметок, оценки новостей, карта дня и броски кубика. Это действие нельзя отменить.',
    confirmLabel: 'Удалить всё',
    confirmClass: 'button--danger',
  });
  if (!ok) return;
  try {
    await api.resetAll();
    showToast('Данные сброшены. Перезагружаем страницу…', 'success');
    window.setTimeout(() => window.location.reload(), 600);
  } catch (error) {
    showToast(error.message, 'error');
  }
}

/* ------------------------------------------------------------------ */
/* Events and boot                                                     */
/* ------------------------------------------------------------------ */

function bindEvents() {
  for (const button of [
    els.editProfileBtn,
    els.editProfileIcon,
    els.openSettingsTop,
  ]) {
    button?.addEventListener('click', () => openSettings('profile'));
  }
  els.editInterestsBtn?.addEventListener('click', () => openSettings('interests'));
  els.newsLogicBtn?.addEventListener('click', () => openSettings('adaptation'));
  els.horoscopeSetupBtn?.addEventListener('click', () => openSettings('profile'));

  els.heroInterests.addEventListener('click', (event) => {
    const trigger = event.target.closest('[data-action="open-interests"]');
    if (trigger) openSettings('interests');
  });

  els.profileForm.addEventListener('submit', saveProfile);
  els.profileBirthDate.addEventListener('input', () => {
    els.profileBirthError.textContent = '';
    els.profileBirthDate.classList.remove('is-invalid');
    updateProfilePreview();
  });

  els.resetAdaptationBtn.addEventListener('click', resetAdaptation);
  els.resetAllBtn.addEventListener('click', resetEverything);

  els.prevMonthBtn.addEventListener('click', () => changeMonth(-1));
  els.nextMonthBtn.addEventListener('click', () => changeMonth(1));
  els.goTodayBtn.addEventListener('click', goToToday);

  els.calendarGrid.addEventListener('click', (event) => {
    const retry = event.target.closest('[data-action="retry-calendar"]');
    if (retry) {
      loadCalendar();
      return;
    }
    const day = event.target.closest('.calendar-day[data-date]');
    if (day) selectDate(day.dataset.date);
  });

  els.habitsList.addEventListener('click', (event) => {
    const toggle = event.target.closest('[data-action="toggle-habit"]');
    if (toggle) {
      toggleHabit(toggle);
      return;
    }
    const remove = event.target.closest('[data-action="delete-habit"]');
    if (remove) {
      deleteHabit(Number(remove.dataset.habitId), remove.dataset.habitName);
      return;
    }
    const retry = event.target.closest('[data-action="retry-habits"]');
    if (retry) loadHabits();
  });

  for (const button of [els.addHabitBtn, els.addHabitLink, els.emptyAddHabitBtn]) {
    button?.addEventListener('click', openHabitModal);
  }
  els.openHistoryBtn.addEventListener('click', openHistory);
  els.habitForm.addEventListener('submit', createHabitFromForm);
  els.colorOptions.addEventListener('click', (event) => {
    const swatch = event.target.closest('.color-swatch');
    if (!swatch) return;
    state.selectedColor = swatch.dataset.color;
    renderColorOptions();
  });

  els.drawTarotBtn.addEventListener('click', drawTarotAction);
  els.rollDiceBtn.addEventListener('click', rollDiceAction);
  els.funRetryBtn.addEventListener('click', () => loadEntertainment());

  els.refreshNewsBtn.addEventListener('click', () => loadNews({ force: true }));
  els.newsEmptyRetry.addEventListener('click', () => loadNews({ force: true }));
  els.loadMoreNews.addEventListener('click', () => {
    state.visibleNews += NEWS_PAGE_SIZE;
    renderNews();
  });

  els.newsList.addEventListener('click', (event) => {
    const why = event.target.closest('[data-action="why"]');
    if (why) {
      const card = why.closest('.news-card');
      const panel = card?.querySelector('.why-panel');
      if (panel) {
        panel.hidden = !panel.hidden;
        why.setAttribute('aria-expanded', String(!panel.hidden));
      }
      return;
    }
    const vote = event.target.closest('[data-action="vote"]');
    if (vote) voteNews(vote);
  });

  els.newsNotices.addEventListener('click', (event) => {
    const retry = event.target.closest('[data-action="refresh-news"]');
    if (retry) loadNews({ force: true });
  });
}

async function boot() {
  cacheDom();
  initBootstrap();
  renderColorOptions();
  renderStaticDates();
  renderInterestOptions();
  updateProfilePreview();
  renderHabits();
  renderCalendar();
  renderFeedContext();
  setHeaderStatus('loading', 'Загрузка ленты');
  bindEvents();

  await loadProfile();

  await Promise.allSettled([
    loadCalendar(),
    loadHabits(),
    loadEntertainment(),
    loadNews(),
  ]);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}
