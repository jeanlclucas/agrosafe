import { checkSanitaryDowntime, type FarmStay } from '@agrosafe/shared';

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
/** Horário de Brasília, sem horário de verão desde 2019. */
const UTC_OFFSET_HOURS = 3;

export interface DemoFarm {
  id: string;
  downtimeHours: number;
}

export interface DemoPerson {
  id: string;
  /** Quem trabalha sempre na mesma granja. Sem ela, a pessoa visita qualquer uma. */
  homeFarmId?: string;
  vehicleId?: string;
  night?: boolean;
}

export interface DemoBlock {
  subject: 'PERSON' | 'VEHICLE';
  reason: 'DOWNTIME_ACTIVE' | 'EXIT_NOT_RECORDED';
  originFarmId: string;
  releaseAt: Date | null;
}

export interface DemoAttempt {
  personId: string;
  vehicleId: string | undefined;
  farmId: string;
  attemptedAt: Date;
  leftAt: Date | null;
  decision: 'ALLOWED' | 'BLOCKED' | 'OVERRIDDEN';
  byFace: boolean;
  blocks: DemoBlock[];
}

/** Sorteio que se repete a cada execução, para os exemplos serem sempre parecidos. */
function createRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/** Simula o movimento das granjas. Quem decide cada entrada é a mesma regra usada pela portaria. */
export function simulateMovement(
  farms: readonly DemoFarm[],
  people: readonly DemoPerson[],
  now: Date,
  days = 60,
): DemoAttempt[] {
  const random = createRandom(2026);
  const history = new Map<string, FarmStay[]>();
  const attempts: DemoAttempt[] = [];
  const localDay = Math.floor((now.getTime() - UTC_OFFSET_HOURS * HOUR_MS) / DAY_MS);

  const check = (subject: DemoBlock['subject'], id: string, farm: DemoFarm, at: Date) => {
    const result = checkSanitaryDowntime({
      stays: history.get(id) ?? [],
      destinationFarmId: farm.id,
      requiredHours: farm.downtimeHours,
      now: at,
    });
    if (result.allowed) return [];
    const releaseAt = result.reason === 'DOWNTIME_ACTIVE' ? result.releaseAt : null;
    return [{ subject, reason: result.reason, originFarmId: result.originFarmId, releaseAt }];
  };

  for (let day = localDay - days; day <= localDay; day++) {
    // 1º de janeiro de 1970 foi uma quinta-feira
    const weekday = (day + 4) % 7;
    const isWeekend = weekday === 0 || weekday === 6;

    for (const person of people) {
      const chance = person.homeFarmId ? (isWeekend ? 0.25 : 0.95) : isWeekend ? 0.05 : 0.38;
      if (random() > chance) continue;

      const farm = person.homeFarmId
        ? farms.find(({ id }) => id === person.homeFarmId)
        : farms[Math.floor(random() ** 1.5 * farms.length)];
      if (!farm) continue;

      const startHour = person.homeFarmId ? (person.night ? 18.8 : 6.7) : 8 + random() * 6;
      const stayHours = person.homeFarmId ? 9 + random() : 0.7 + random() * 2.5;
      const attemptedAt = new Date(
        day * DAY_MS + (UTC_OFFSET_HOURS + startHour + random() * 0.6) * HOUR_MS,
      );
      if (attemptedAt > now) continue;

      const { vehicleId } = person;
      const blocks = [
        ...check('PERSON', person.id, farm, attemptedAt),
        ...(vehicleId ? check('VEHICLE', vehicleId, farm, attemptedAt) : []),
      ];
      const decision = !blocks.length ? 'ALLOWED' : random() < 0.12 ? 'OVERRIDDEN' : 'BLOCKED';
      const exit = new Date(attemptedAt.getTime() + stayHours * HOUR_MS);
      const leftAt = decision === 'BLOCKED' || exit > now ? null : exit;

      attempts.push({
        personId: person.id,
        vehicleId,
        farmId: farm.id,
        attemptedAt,
        leftAt,
        decision,
        byFace: random() < 0.7,
        blocks,
      });
      if (decision === 'BLOCKED') continue;
      for (const id of vehicleId ? [person.id, vehicleId] : [person.id]) {
        history.set(id, [...(history.get(id) ?? []), { farmId: farm.id, leftAt }]);
      }
    }
  }
  return attempts;
}
