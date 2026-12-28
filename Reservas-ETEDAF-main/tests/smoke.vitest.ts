import { describe, expect, it } from 'vitest';
import { environment as devEnv } from '../src/environments/environment';
import { environment as prodEnv } from '../src/environments/environment.prod';
import { AULAS_DISPONIVEIS, TURMAS_DISPONIVEIS } from '../src/app/constants/horarios.constants';
import {
  formatIsoDateBr,
  getMonthIsoDates,
  getWeeklyBookingWindow,
  parseTimeSlots,
} from '../src/app/utils/date.util';

describe('Frontend smoke & utility tests', () => {
  it('defines valid development environment configuration', () => {
    expect(devEnv.production).toBe(false);
    expect(devEnv.apiUrl).toMatch(/^(https?:\/\/|\/api)/);
  });

  it('defines valid production environment configuration', () => {
    expect(prodEnv.production).toBe(true);
    expect(prodEnv.apiUrl).toMatch(/^(https:\/\/|\/api$)/);
  });

  it('exports standard slots and classes constants', () => {
    expect(AULAS_DISPONIVEIS.length).toBeGreaterThanOrEqual(14);
    expect(TURMAS_DISPONIVEIS.length).toBeGreaterThan(0);
  });

  it('generates exact month ISO dates without timezone drift', () => {
    const feb2025 = getMonthIsoDates(1, 2025);
    expect(feb2025[0]).toBe('2025-02-01');
    expect(feb2025[feb2025.length - 1]).toBe('2025-02-28');
    expect(feb2025.length).toBe(28);
  });

  it('formats ISO date to DD/MM/YYYY and parses time slots safely', () => {
    expect(formatIsoDateBr('2026-12-16')).toBe('16/12/2026');
    expect(parseTimeSlots('Aula 01, Aula 02 ,  Noite 1 ')).toEqual([
      'Aula 01',
      'Aula 02',
      'Noite 1',
    ]);
  });

  it('computes a Saturday-to-Friday booking window without past days', () => {
    // Wednesday 2026-12-16 -> allows Wed 16 through Fri 18
    const midWeek = getWeeklyBookingWindow(new Date(2026, 11, 16));
    expect(midWeek.minDate).toBe('2026-12-16');
    expect(midWeek.maxDate).toBe('2026-12-18');

    // Saturday 2026-12-19 -> allows Sat 19 through next Fri 25
    const saturday = getWeeklyBookingWindow(new Date(2026, 11, 19));
    expect(saturday.minDate).toBe('2026-12-19');
    expect(saturday.maxDate).toBe('2026-12-25');
  });
});
