import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { api, type Farm, type Filters } from '../api';

/** Todas as consultas de uma lista começam por ['list', recurso], para recarregá-las juntas. */
export const useList = <T>(resource: string, filters: Filters) =>
  useQuery({
    queryKey: ['list', resource, filters],
    queryFn: () => api.list<T>(resource, filters),
    placeholderData: keepPreviousData,
  });

export const useFarms = () => useList<Farm>('farms', { active: true, pageSize: 100 });

/** Espera a pessoa parar de digitar antes de buscar. */
export function useDebounced<T>(value: T, delay = 300): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return settled;
}

/** Horário atual, atualizado no intervalo pedido. */
export function useNow(interval: number): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), interval);
    return () => clearInterval(timer);
  }, [interval]);
  return now;
}
