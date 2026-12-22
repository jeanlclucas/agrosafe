import { formatCnpj, PERSON_TYPE_LABEL, PERSON_TYPES, ROLE_LABEL, ROLES } from '@agrosafe/shared';
import type { Company, Farm, Person, User, Vehicle } from '../../api';
import type { Column } from '../../components/Table';

export interface FormField {
  name: string;
  label: string;
  type?: 'text' | 'number' | 'email' | 'tel' | 'password' | 'select';
  hint?: string;
  optional?: boolean;
  /** Só aparece, ou só é obrigatório, ao criar. */
  requiredOnCreate?: boolean;
  options?: { value: string; label: string }[];
  /** Opções vindas de outro cadastro. */
  source?: 'companies' | 'farms';
}

export type Row = { id: string; active: boolean } & Record<string, unknown>;

export interface Resource {
  /** Caminho na API e no endereço da página. */
  path: string;
  title: string;
  singular: string;
  search: string;
  columns: Column<Row>[];
  fields: FormField[];
  name: (row: Row) => string;
}

/** Descreve um cadastro com o tipo certo de linha e o entrega no formato comum das telas. */
function define<T extends { id: string; active: boolean }>(
  resource: Omit<Resource, 'columns' | 'name'> & {
    columns: Column<T>[];
    name: (row: T) => string;
  },
): Resource {
  return resource as unknown as Resource;
}

const options = <T extends string>(values: readonly T[], labels: Record<T, string>) =>
  values.map((value) => ({ value, label: labels[value] }));

const phone: FormField = {
  name: 'phone',
  label: 'Telefone',
  type: 'tel',
  optional: true,
  hint: 'Com DDD',
};
const company: FormField = {
  name: 'companyId',
  label: 'Empresa',
  type: 'select',
  optional: true,
  source: 'companies',
};

export const PEOPLE = define<Person>({
  path: 'people',
  title: 'Pessoas',
  singular: 'pessoa',
  search: 'Buscar pelo nome',
  name: (row) => row.fullName,
  columns: [
    { title: 'Nome', render: (row) => row.fullName },
    { title: 'CPF', render: (row) => row.cpf ?? '-' },
    { title: 'Tipo', render: (row) => PERSON_TYPE_LABEL[row.type] },
    { title: 'Rosto', render: (row) => (row.face ? 'Cadastrado' : 'Não cadastrado') },
  ],
  fields: [
    { name: 'fullName', label: 'Nome completo' },
    { name: 'cpf', label: 'CPF' },
    {
      name: 'type',
      label: 'Tipo',
      type: 'select',
      options: options(PERSON_TYPES, PERSON_TYPE_LABEL),
    },
    { name: 'jobTitle', label: 'Função', optional: true },
    phone,
    company,
    {
      name: 'homeFarmId',
      label: 'Granja onde trabalha',
      type: 'select',
      optional: true,
      source: 'farms',
    },
  ],
});

const VEHICLES = define<Vehicle>({
  path: 'vehicles',
  title: 'Veículos',
  singular: 'veículo',
  search: 'Buscar pela placa ou modelo',
  name: (row) => row.plate,
  columns: [
    { title: 'Placa', render: (row) => row.plate },
    { title: 'Modelo', render: (row) => row.model },
    { title: 'Tipo', render: (row) => row.type },
    { title: 'Empresa', render: (row) => row.company?.name ?? '-' },
  ],
  fields: [
    { name: 'plate', label: 'Placa' },
    { name: 'model', label: 'Modelo' },
    { name: 'type', label: 'Tipo', hint: 'Caminhão, carro, trator…' },
    company,
  ],
});

const COMPANIES = define<Company>({
  path: 'companies',
  title: 'Empresas',
  singular: 'empresa',
  search: 'Buscar pelo nome ou CNPJ',
  name: (row) => row.name,
  columns: [
    { title: 'Nome', render: (row) => row.name },
    { title: 'CNPJ', render: (row) => formatCnpj(row.cnpj) },
    { title: 'Telefone', render: (row) => row.phone ?? '-' },
  ],
  fields: [{ name: 'name', label: 'Nome' }, { name: 'cnpj', label: 'CNPJ' }, phone],
});

const FARMS = define<Farm>({
  path: 'farms',
  title: 'Granjas',
  singular: 'granja',
  search: 'Buscar pelo nome ou código',
  name: (row) => row.name,
  columns: [
    { title: 'Nome', render: (row) => row.name },
    { title: 'Código', render: (row) => row.code },
    { title: 'Cidade', render: (row) => `${row.city}, ${row.state}` },
    { title: 'Vazio exigido', render: (row) => `${row.downtimeHours} h` },
  ],
  fields: [
    { name: 'name', label: 'Nome' },
    { name: 'code', label: 'Código' },
    { name: 'city', label: 'Cidade' },
    { name: 'state', label: 'Estado', hint: 'Sigla, como PR' },
    {
      name: 'downtimeHours',
      label: 'Vazio sanitário exigido, em horas',
      type: 'number',
      hint: 'Vale para quem vem de outra granja.',
    },
  ],
});

const USERS = define<User>({
  path: 'users',
  title: 'Usuários',
  singular: 'usuário',
  search: 'Buscar pelo nome ou e-mail',
  name: (row) => row.name,
  columns: [
    { title: 'Nome', render: (row) => row.name },
    { title: 'E-mail', render: (row) => row.email },
    { title: 'Perfil', render: (row) => ROLE_LABEL[row.role] },
  ],
  fields: [
    { name: 'name', label: 'Nome' },
    { name: 'email', label: 'E-mail', type: 'email' },
    { name: 'role', label: 'Perfil', type: 'select', options: options(ROLES, ROLE_LABEL) },
    {
      name: 'password',
      label: 'Senha',
      type: 'password',
      requiredOnCreate: true,
      hint: 'Mínimo de 10 caracteres. Ao editar, deixe em branco para manter a atual.',
    },
  ],
});

export const RESOURCES = [PEOPLE, VEHICLES, COMPANIES, FARMS, USERS];
