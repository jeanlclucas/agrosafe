const HOUR_IN_MS = 60 * 60 * 1000;

/** Passagem de uma pessoa ou de um veículo por uma granja. */
export interface FarmStay {
  farmId: string;
  /** `null` enquanto a saída não foi registrada. */
  leftAt: Date | null;
}

export interface SanitaryCheckInput {
  stays: readonly FarmStay[];
  destinationFarmId: string;
  /** Horas de vazio exigidas pela granja de destino. */
  requiredHours: number;
  now: Date;
}

export type SanitaryCheck =
  | { allowed: true }
  /** Consta como dentro de outra granja: sem a saída, não há prazo a calcular. */
  | { allowed: false; reason: 'EXIT_NOT_RECORDED'; originFarmId: string }
  | { allowed: false; reason: 'DOWNTIME_ACTIVE'; originFarmId: string; releaseAt: Date };

/**
 * Decide se a entrada respeita o vazio sanitário.
 * O prazo conta da saída mais recente de qualquer granja diferente da de destino.
 */
export function checkSanitaryDowntime(input: SanitaryCheckInput): SanitaryCheck {
  const { stays, destinationFarmId, requiredHours, now } = input;

  if (!Number.isFinite(requiredHours) || requiredHours < 0) {
    throw new RangeError('requiredHours deve ser um número maior ou igual a zero');
  }

  let latest: { farmId: string; leftAt: Date } | undefined;

  for (const { farmId, leftAt } of stays) {
    if (farmId === destinationFarmId) continue;
    if (!leftAt) return { allowed: false, reason: 'EXIT_NOT_RECORDED', originFarmId: farmId };
    // Data inválida geraria comparações sempre falsas e liberaria a entrada
    if (Number.isNaN(leftAt.getTime())) throw new RangeError('leftAt contém uma data inválida');
    if (!latest || leftAt > latest.leftAt) latest = { farmId, leftAt };
  }

  if (!latest) return { allowed: true };

  const releaseAt = new Date(latest.leftAt.getTime() + requiredHours * HOUR_IN_MS);
  if (now >= releaseAt) return { allowed: true };

  return { allowed: false, reason: 'DOWNTIME_ACTIVE', originFarmId: latest.farmId, releaseAt };
}
