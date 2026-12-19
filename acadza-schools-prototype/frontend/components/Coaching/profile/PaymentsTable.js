import { Spinner, Table } from '@components/Coaching/ui';
import { METHOD_LABEL, formatDate, formatINR } from '../../../coaching/utils/format';

const COLUMNS = [
  { key: 'paidOn', label: 'Date paid', render: (r) => formatDate(r.paidOn) },
  { key: 'amount', label: 'Amount', align: 'right', render: (r) => formatINR(r.amount) },
  { key: 'method', label: 'Method', render: (r) => METHOD_LABEL[r.method] || r.method },
  { key: 'reference', label: 'Reference', render: (r) => r.reference || '-' },
  { key: 'recordedBy', label: 'Entered by', render: (r) => r.recordedBy?.name || '-' },
  { key: 'createdAt', label: 'Entered on', render: (r) => formatDate(r.createdAt?.slice(0, 10)) },
];

export function PaymentsTable({ payments }) {
  if (!payments) return <Spinner />;
  return (
    <Table
      columns={COLUMNS}
      rows={payments.map((p) => ({ ...p, id: p._id }))}
      empty="No payments yet. The student is admitted when the first instalment is fully paid."
    />
  );
}
