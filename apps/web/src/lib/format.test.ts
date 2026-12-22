import { describe, expect, it } from 'vitest';
import { formatCountdown, formatDuration, toLocalInput } from './format';

const HOUR = 3_600_000;

describe('formatDuration', () => {
  it('usa as duas maiores unidades', () => {
    expect(formatDuration(51 * HOUR + 60_000)).toBe('2 dias e 3 h');
    expect(formatDuration(24 * HOUR)).toBe('1 dia');
    expect(formatDuration(5.2 * HOUR)).toBe('5 h e 12 min');
    expect(formatDuration(20_000)).toBe('menos de 1 min');
  });
});

describe('formatCountdown', () => {
  it('passa de 24 horas e não fica negativa', () => {
    expect(formatCountdown(34 * HOUR + 5_000)).toBe('34:00:05');
    expect(formatCountdown(-1)).toBe('00:00:00');
  });

  it('só chega a zero quando o prazo realmente termina', () => {
    expect(formatCountdown(1)).toBe('00:00:01');
  });
});

describe('toLocalInput', () => {
  it('representa o mesmo instante no horário local', () => {
    const date = new Date(2026, 11, 22, 15, 30);
    expect(toLocalInput(date)).toBe('2026-12-22T15:30');
  });
});
