export const paginate = ({ page, pageSize }: { page: number; pageSize: number }) => ({
  skip: (page - 1) * pageSize,
  take: pageSize,
});

export const contains = (q: string) => ({ contains: q, mode: 'insensitive' as const });
