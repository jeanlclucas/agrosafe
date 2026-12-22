import { describe, expect, it } from 'vitest';
import { simulateMovement } from './movement';

const farms = [
  { id: 'a', downtimeHours: 48 },
  { id: 'b', downtimeHours: 72 },
];
const people = [
  { id: 'funcionario', homeFarmId: 'a' },
  { id: 'vigia', homeFarmId: 'b', night: true },
  { id: 'veterinaria' },
  { id: 'motorista', vehicleId: 'caminhao' },
];
const now = new Date('2026-12-22T18:00:00Z');
const DAYS = 365;
const attempts = simulateMovement(farms, people, now, DAYS);

describe('simulateMovement', () => {
  it('nunca libera, sem gestor, quem não cumpriu o prazo', () => {
    let compared = 0;
    for (const { id } of people) {
      const visits = attempts.filter(({ personId, leftAt }) => personId === id && leftAt);
      visits.slice(1).forEach((visit, index) => {
        const previous = visits[index]!;
        if (visit.farmId === previous.farmId || visit.decision !== 'ALLOWED') return;
        const required = farms.find((farm) => farm.id === visit.farmId)!.downtimeHours;
        const hours = (visit.attemptedAt.getTime() - previous.leftAt!.getTime()) / 3_600_000;
        expect(hours).toBeGreaterThanOrEqual(required);
        compared++;
      });
    }
    expect(compared).toBeGreaterThan(3);
  });

  it('gera os três resultados, sem nada no futuro', () => {
    expect(new Set(attempts.map(({ decision }) => decision)).size).toBe(3);
    for (const { attemptedAt, leftAt } of attempts) {
      expect(attemptedAt <= now && (!leftAt || leftAt <= now)).toBe(true);
    }
  });

  it('é igual a cada execução', () => {
    expect(simulateMovement(farms, people, now, DAYS)).toEqual(attempts);
  });
});
