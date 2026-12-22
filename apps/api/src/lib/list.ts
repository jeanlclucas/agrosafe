export const paginate = ({ page, pageSize }: { page: number; pageSize: number }) => ({
  skip: (page - 1) * pageSize,
  take: pageSize,
});

/** Busca o texto como foi digitado: no LIKE, `%` e `_` valeriam por qualquer caractere. */
export const contains = (q: string) => ({
  contains: q.replace(/[\\%_]/g, '\\$&'),
  mode: 'insensitive' as const,
});
