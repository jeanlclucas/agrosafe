import { describe, expect, it } from 'vitest';
import { checkSanitaryDowntime, type FarmStay } from './sanitary';

const now = new Date('2026-01-10T12:00:00Z');
const hoursAgo = (hours: number) => new Date(now.getTime() - hours * 3_600_000);

const check = (stays: FarmStay[], requiredHours = 48) =>
  checkSanitaryDowntime({ stays, destinationFarmId: 'B', requiredHours, now });

describe('checkSanitaryDowntime', () => {
  it('libera quem nunca esteve em outra granja', () => {
    expect(check([])).toEqual({ allowed: true });
  });

  it('libera o retorno à mesma granja', () => {
    expect(check([{ farmId: 'B', leftAt: hoursAgo(1) }])).toEqual({ allowed: true });
  });

  it('bloqueia dentro do prazo e informa quando libera', () => {
    expect(check([{ farmId: 'A', leftAt: hoursAgo(10) }])).toEqual({
      allowed: false,
      reason: 'DOWNTIME_ACTIVE',
      originFarmId: 'A',
      releaseAt: new Date('2026-01-12T02:00:00Z'),
    });
  });

  it('libera no instante exato em que o prazo termina', () => {
    expect(check([{ farmId: 'A', leftAt: hoursAgo(48) }]).allowed).toBe(true);
    expect(check([{ farmId: 'A', leftAt: hoursAgo(47.999) }]).allowed).toBe(false);
  });

  it('usa o prazo da granja de destino', () => {
    const stays = [{ farmId: 'A', leftAt: hoursAgo(50) }];
    expect(check(stays, 48).allowed).toBe(true);
    expect(check(stays, 72).allowed).toBe(false);
  });

  it('considera a saída mais recente, em qualquer ordem', () => {
    const stays = [
      { farmId: 'A', leftAt: hoursAgo(100) },
      { farmId: 'C', leftAt: hoursAgo(5) },
      { farmId: 'D', leftAt: hoursAgo(60) },
    ];
    expect(check(stays)).toMatchObject({ allowed: false, originFarmId: 'C' });
    expect(check(stays.reverse())).toMatchObject({ allowed: false, originFarmId: 'C' });
  });

  it('não esquece a outra granja após uma passagem pela granja de destino', () => {
    const stays = [
      { farmId: 'A', leftAt: hoursAgo(10) },
      { farmId: 'B', leftAt: hoursAgo(2) },
    ];
    expect(check(stays)).toMatchObject({ allowed: false, originFarmId: 'A' });
  });

  it('bloqueia quem ainda consta dentro de outra granja', () => {
    expect(check([{ farmId: 'A', leftAt: null }])).toEqual({
      allowed: false,
      reason: 'EXIT_NOT_RECORDED',
      originFarmId: 'A',
    });
  });

  it('recusa dados inválidos em vez de liberar a entrada', () => {
    expect(() => check([], -1)).toThrow(RangeError);
    expect(() => check([], Number.NaN)).toThrow(RangeError);
    expect(() => check([{ farmId: 'A', leftAt: new Date('x') }])).toThrow(RangeError);
  });
});
