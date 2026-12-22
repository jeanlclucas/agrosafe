export const formatDateTime = (value: string | Date): string =>
  new Date(value).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

const MINUTE = 60_000;

/** Duração em até duas unidades: "2 dias e 3 h", "5 h e 12 min" ou "8 min". */
export function formatDuration(milliseconds: number): string {
  const total = Math.max(0, Math.floor(milliseconds / MINUTE));
  const days = Math.floor(total / 1440);
  const hours = Math.floor((total % 1440) / 60);
  const minutes = total % 60;
  const parts = [
    days && `${days} ${days === 1 ? 'dia' : 'dias'}`,
    hours && `${hours} h`,
    !days && minutes && `${minutes} min`,
  ].filter(Boolean);
  return parts.length ? parts.join(' e ') : 'menos de 1 min';
}

/** Contagem regressiva no formato HH:MM:SS. As horas passam de 24 quando preciso. */
export function formatCountdown(milliseconds: number): string {
  const total = Math.max(0, Math.ceil(milliseconds / 1000));
  return [Math.floor(total / 3600), Math.floor((total % 3600) / 60), total % 60]
    .map((value) => String(value).padStart(2, '0'))
    .join(':');
}

/** Valor para um campo `datetime-local`, que usa o horário do computador. */
export function toLocalInput(date: Date): string {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * MINUTE);
  return local.toISOString().slice(0, 16);
}
