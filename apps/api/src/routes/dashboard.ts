import { dashboardQuerySchema, type Dashboard } from '@agrosafe/shared';
import type { FastifyInstance } from 'fastify';
import type { Db } from '../lib/db';

const TIME_ZONE = 'America/Sao_Paulo';

export function dashboardRoutes(app: FastifyInstance, db: Db): void {
  app.get('/dashboard', async (request): Promise<Dashboard> => {
    const { days } = dashboardQuerySchema.parse(request.query);

    // Os dias seguem o horário de Brasília, e os dias sem movimento aparecem com zero
    const byDay = db.$queryRaw<Dashboard['byDay']>`
      WITH today AS (SELECT (now() AT TIME ZONE ${TIME_ZONE})::date AS value)
      SELECT to_char(day, 'YYYY-MM-DD') AS date,
             count(a.id) FILTER (WHERE a.decision <> 'BLOCKED')::int AS entries,
             count(a.id) FILTER (WHERE a.decision = 'BLOCKED')::int AS blocked
      FROM today, generate_series(today.value - ${days - 1}::int, today.value, '1 day') AS day
      LEFT JOIN "AccessAttempt" a
        ON a."attemptedAt" >= day::timestamp AT TIME ZONE ${TIME_ZONE}
       AND a."attemptedAt" < (day + interval '1 day')::timestamp AT TIME ZONE ${TIME_ZONE}
      GROUP BY day ORDER BY day`;

    const byFarm = db.$queryRaw<Dashboard['byFarm']>`
      SELECT f.id, f.name,
             count(a.id) FILTER (WHERE a.decision <> 'BLOCKED')::int AS entries,
             count(a.id) FILTER (WHERE a.decision = 'BLOCKED')::int AS blocked
      FROM "Farm" f
      LEFT JOIN "AccessAttempt" a
        ON a."farmId" = f.id
       AND a."attemptedAt" >=
           ((now() AT TIME ZONE ${TIME_ZONE})::date - ${days - 1}::int)::timestamp
           AT TIME ZONE ${TIME_ZONE}
      WHERE f.active OR a.id IS NOT NULL
      GROUP BY f.id ORDER BY entries DESC, f.name LIMIT 8`;

    // Quem saiu há menos tempo do que o maior prazo ainda pode ser bloqueado em alguma granja
    const inDowntime = db.$queryRaw<{ count: number }[]>`
      SELECT count(DISTINCT s."personId")::int AS count
      FROM "Stay" s
      WHERE s."leftAt" > now() - (SELECT coalesce(max("downtimeHours"), 0) FROM "Farm" WHERE active)
                               * interval '1 hour'
        AND NOT EXISTS (
          SELECT 1 FROM "Stay" o WHERE o."personId" = s."personId" AND o."leftAt" IS NULL)`;

    const [dayRows, farmRows, [downtime], people, vehicles] = await Promise.all([
      byDay,
      byFarm,
      inDowntime,
      db.stay.count({ where: { leftAt: null, personId: { not: null } } }),
      db.stay.count({ where: { leftAt: null, vehicleId: { not: null } } }),
    ]);
    return {
      inside: { people, vehicles },
      inDowntime: downtime?.count ?? 0,
      byDay: dayRows,
      byFarm: farmRows,
    };
  });
}
