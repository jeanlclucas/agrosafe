import type { Decision, PersonType, Role } from './constants';

export const PERSON_TYPE_LABEL: Record<PersonType, string> = {
  EMPLOYEE: 'Funcionário',
  VISITOR: 'Visitante',
  CONTRACTOR: 'Prestador de serviço',
  DRIVER: 'Motorista',
};

export const DECISION_LABEL: Record<Decision, string> = {
  ALLOWED: 'Liberado',
  BLOCKED: 'Bloqueado',
  OVERRIDDEN: 'Liberado por gestor',
};

export const ROLE_LABEL: Record<Role, string> = {
  ADMIN: 'Administrador',
  MANAGER: 'Gestor',
  OPERATOR: 'Portaria',
};
