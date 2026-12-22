import { useState } from 'react';
import { errorMessage, type AuditItem } from '../api';
import { Table, type Column } from '../components/Table';
import { Notice, PageHeader, Pagination } from '../components/ui';
import { formatDateTime } from '../lib/format';
import { useList } from '../lib/queries';

const PAGE_SIZE = 30;

const ACTIONS: Record<string, string> = {
  CREATE: 'Criou',
  UPDATE: 'Alterou',
  DELETE: 'Apagou',
  REVOKE: 'Revogou',
  OVERRIDE: 'Liberou apesar do bloqueio',
  CORRECT_EXIT: 'Corrigiu a saída',
  EXPORT: 'Exportou',
  ANONYMIZE: 'Apagou os dados pessoais',
};
const ENTITIES: Record<string, string> = {
  User: 'Usuário',
  Company: 'Empresa',
  Farm: 'Granja',
  Person: 'Pessoa',
  Vehicle: 'Veículo',
  LgpdConsent: 'Consentimento',
  FaceTemplate: 'Rosto',
  AccessAttempt: 'Histórico de acessos',
  Stay: 'Permanência',
};

const columns: Column<AuditItem>[] = [
  { title: 'Data', render: (row) => formatDateTime(row.createdAt) },
  { title: 'Usuário', render: (row) => row.user.name },
  { title: 'Ação', render: (row) => ACTIONS[row.action] ?? row.action },
  { title: 'Registro', render: (row) => ENTITIES[row.entity] ?? row.entity },
];

export function Audit() {
  const [page, setPage] = useState(1);
  const audit = useList<AuditItem>('audit', { page, pageSize: PAGE_SIZE });

  return (
    <div className="space-y-6">
      <PageHeader title="Auditoria" />
      {audit.isError && <Notice kind="error">{errorMessage(audit.error)}</Notice>}
      {audit.data && (
        <>
          <Table
            caption="Ações dos usuários"
            columns={columns}
            rows={audit.data.items}
            stale={audit.isPlaceholderData}
          />
          <Pagination
            page={page}
            pageSize={PAGE_SIZE}
            total={audit.data.total}
            onChange={setPage}
          />
        </>
      )}
    </div>
  );
}
