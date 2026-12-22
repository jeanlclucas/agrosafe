interface Movement {
  entries: number;
  blocked: number;
}

export interface Dashboard {
  inside: { people: number; vehicles: number };
  /** Pessoas que ainda podem ser bloqueadas em alguma granja. */
  inDowntime: number;
  /** Um item por dia, inclusive os sem movimento. `date` no formato AAAA-MM-DD. */
  byDay: ({ date: string } & Movement)[];
  byFarm: ({ id: string; name: string } & Movement)[];
}
