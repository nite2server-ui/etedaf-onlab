const ALLOWED_TIME_SLOTS = Object.freeze([
  'Aula 01',
  'Aula 02',
  'Aula 03',
  'Aula 04',
  'Aula 05',
  'Aula 06',
  'Aula 07',
  'Aula 08',
  'Aula 09',
  'Noite 1',
  'Noite 2',
  'Noite 3',
  'Noite 4',
  'Noite 5',
]);

const ALLOWED_TIME_SLOTS_SET = new Set(ALLOWED_TIME_SLOTS);

function normalizeReservationTimes(timeValue) {
  if (!timeValue || typeof timeValue !== 'string') {
    return [];
  }

  return timeValue
    .split(',')
    .map((time) => time.trim())
    .filter(Boolean);
}

function areValidTimeSlots(timeValue) {
  const slots = normalizeReservationTimes(timeValue);
  return slots.length > 0 && slots.every((slot) => ALLOWED_TIME_SLOTS_SET.has(slot));
}

function isValidCalendarDate(dateStr) {
  if (typeof dateStr !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return false;
  }

  const [year, month, day] = dateStr.split('-').map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

function getSaoPauloDateIso(now = new Date()) {
  const parts = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
    .formatToParts(now)
    .reduce((acc, part) => {
      if (part.type !== 'literal') {
        acc[part.type] = part.value;
      }
      return acc;
    }, {});

  return `${parts.year}-${parts.month}-${parts.day}`;
}

function getWeeklyBookingWindowSaoPaulo(now = new Date()) {
  const todayIso = getSaoPauloDateIso(now);
  const [year, month, day] = todayIso.split('-').map(Number);
  const todayUtc = new Date(Date.UTC(year, month - 1, day));
  const dayOfWeek = todayUtc.getUTCDay(); // 0=Dom ... 5=Sex, 6=Sab
  const daysUntilFriday = dayOfWeek === 6 ? 6 : 5 - dayOfWeek;
  const fridayUtc = new Date(todayUtc.getTime() + daysUntilFriday * 24 * 60 * 60 * 1000);
  const maxDate = fridayUtc.toISOString().slice(0, 10);

  return {
    minDate: todayIso,
    maxDate,
  };
}

function isDateWithinBookingWindow(dateStr, now = new Date()) {
  if (!isValidCalendarDate(dateStr)) {
    return false;
  }

  const { minDate, maxDate } = getWeeklyBookingWindowSaoPaulo(now);
  return dateStr >= minDate && dateStr <= maxDate;
}

function hasTimeConflict(existingTimeValue, requestedTimes) {
  const existingTimes = normalizeReservationTimes(existingTimeValue);
  return requestedTimes.some((time) => existingTimes.includes(time));
}

module.exports = {
  ALLOWED_TIME_SLOTS,
  areValidTimeSlots,
  getSaoPauloDateIso,
  getWeeklyBookingWindowSaoPaulo,
  hasTimeConflict,
  isDateWithinBookingWindow,
  isValidCalendarDate,
  normalizeReservationTimes,
};
