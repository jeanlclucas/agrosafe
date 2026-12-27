import { useQuery } from '@tanstack/react-query';
import { api } from '../api';

/** Pessoas dos dados de exemplo, uma para cada situação da portaria. */
export const DEMO_PEOPLE = [
  { name: 'Patrícia Lemos', cpf: '00000000272', hint: 'Saiu de Santa Clara há menos de 72 horas' },
  { name: 'Rogério Dias', cpf: '00000000353', hint: 'Já cumpriu o vazio sanitário' },
  { name: 'Carlos Menezes', cpf: '00000000191', hint: 'Está dentro da Granja Boa Vista' },
];

export const DEMO_JUSTIFICATION_HINT = 'Na demonstração, este texto não é guardado.';

/** Cobre o tempo de um servidor gratuito acordar. */
export const WAKE_UP = { retry: 4, retryDelay: 3000 };

export const useHealth = () =>
  useQuery({ queryKey: ['health'], queryFn: api.health, staleTime: Infinity, ...WAKE_UP });

/** Se este é o site público de demonstração, com cadastros e câmera desligados. */
export const useDemo = (): boolean => useHealth().data?.demo ?? false;
