import { format, startOfToday } from 'date-fns';

export function getTodayIsoDate(now: Date = startOfToday()): string {
  return format(now, 'yyyy-MM-dd');
}

export function getSaoPauloTimestamp(now: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });

  const parts = formatter
    .formatToParts(now)
    .filter((part) => part.type !== 'literal')
    .reduce(
      (acc, part) => {
        acc[part.type] = part.value;
        return acc;
      },
      {} as Record<string, string>
    );

  return `${parts['year']}-${parts['month']}-${parts['day']} ${parts['hour']}:${parts['minute']}:${parts['second']}`;
}

export function getWeeklyBookingWindow(referenceDate: Date = startOfToday()): {
  minDate: string;
  maxDate: string;
} {
  const today = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );
  const dayOfWeek = today.getDay(); // 0=Dom ... 5=Sex, 6=Sab
  const daysUntilFriday = dayOfWeek === 6 ? 6 : 5 - dayOfWeek;

  const friday = new Date(today);
  friday.setDate(today.getDate() + daysUntilFriday);

  return {
    minDate: format(today, 'yyyy-MM-dd'),
    maxDate: format(friday, 'yyyy-MM-dd'),
  };
}

export function getMonthIsoDates(monthZeroIndexed: number, year: number): string[] {
  const totalDays = new Date(year, monthZeroIndexed + 1, 0).getDate();
  const days: string[] = [];

  for (let day = 1; day <= totalDays; day++) {
    days.push(format(new Date(year, monthZeroIndexed, day), 'yyyy-MM-dd'));
  }

  return days;
}

export function formatIsoDateBr(dataISO: string): string {
  if (!dataISO || !dataISO.includes('-')) {
    return dataISO;
  }

  const [ano, mes, dia] = dataISO.split('-');
  return `${dia}/${mes}/${ano}`;
}

export function parseTimeSlots(timeValue: string): string[] {
  if (!timeValue) {
    return [];
  }

  return timeValue
    .split(',')
    .map((slot) => slot.trim())
    .filter(Boolean);
}
