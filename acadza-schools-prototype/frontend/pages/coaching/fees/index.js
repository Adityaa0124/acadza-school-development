import { useEffect, useState } from 'react';
import Link from '@components/Coaching/Link';
import { useSelector } from '../../../coaching/store/hooks';
import { RequireRole } from '@components/Coaching/RequireRole';
import { Badge, Card, Checkbox, EmptyState, ErrorBanner, Field, FilterBar, LINK, PageHeader, Select, Spinner, StatusBadge, Table } from '@components/Coaching/ui';
import { StatTile } from '@components/Coaching/dashboard/StatTile';
import { api } from '../../../coaching/services/endpoints';
import { addDaysISO, formatDate, formatINR, todayIST } from '../../../coaching/utils/format';
import Shell from '@components/Coaching/Shell';

function endOfMonth(iso) {
  const [y, m] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
}

function FeesContent() {
  const isOwner = useSelector((s) => s.auth.user?.role) === 'superadmin';
  const [centreId, setCentreId] = useState('');
  const [batchId, setBatchId] = useState('');
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [dueBy, setDueBy] = useState('');
  const [centres, setCentres] = useState([]);
  const [batches, setBatches] = useState([]);
  const [totals, setTotals] = useState(null);
  const [dues, setDues] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (isOwner) api.listCentres().then((res) => setCentres(res.centres)).catch(setError);
  }, [isOwner]);

  useEffect(() => {
    api.listBatches({ centreId: centreId || undefined }).then((res) => setBatches(res.batches)).catch(setError);
  }, [centreId]);

  useEffect(() => {
    if (!isOwner) return undefined;
    let active = true;
    api.getDashboard({ centreId: centreId || undefined })
      .then((res) => { if (active) setTotals(res.fees); })
      .catch((err) => { if (active) setError(err); });
    return () => { active = false; };
  }, [isOwner, centreId]);

  useEffect(() => {
    let active = true;
    const today = todayIST();
    const dueByDate = dueBy === 'week' ? addDaysISO(today, 7) : dueBy === 'month' ? endOfMonth(today) : undefined;
    setError(null);
    api.listDues({
      centreId: centreId || undefined,
      batchId: batchId || undefined,
      overdueOnly: overdueOnly || undefined,
      dueBy: dueByDate,
    })
      .then((res) => { if (active) setDues(res.dues); })
      .catch((err) => { if (active) setError(err); });
    return () => { active = false; };
  }, [centreId, batchId, overdueOnly, dueBy]);

  const filtered = Boolean(centreId || batchId || overdueOnly || dueBy);
  const columns = [
    { key: 'student', label: 'Student', render: (r) => (
      <Link href={`/students/${r.student._id}`} className={LINK}>{r.student.name}</Link>
    ) },
    { key: 'batch', label: 'Batch', render: (r) => r.batch.name },
    ...(isOwner ? [{ key: 'centre', label: 'Centre', render: (r) => r.centre.name }] : []),
    { key: 'parentPhone', label: 'Parent mobile', render: (r) => <span className="tabular-nums">{r.student.parentPhone}</span> },
    { key: 'payable', label: 'Fee payable', align: 'right', render: (r) => formatINR(r.payable) },
    { key: 'paid', label: 'Received', align: 'right', render: (r) => formatINR(r.paid) },
    { key: 'pending', label: 'Pending', align: 'right', render: (r) => <span className="font-semibold">{formatINR(r.pending)}</span> },
    { key: 'nextDue', label: 'Next due', render: (r) => (r.nextDue
      ? <span className="whitespace-nowrap tabular-nums">{formatINR(r.nextDue.amount)} · {formatDate(r.nextDue.dueDate)}</span>
      : '-') },
    { key: 'status', label: 'Status', render: (r) => (
      <div className="space-y-1">
        <span className="inline-flex flex-wrap gap-1">
          <StatusBadge status={r.status} />
          {r.isOverdue
            ? <Badge tone="bad" icon="alert">Overdue {formatINR(r.overdueAmount)}</Badge>
            : <Badge tone="neutral" icon="clock">Due</Badge>}
        </span>
        {r.admissionRemaining > 0 && (
          <p className="whitespace-nowrap text-xs text-muted">{`${formatINR(r.admissionRemaining)} more to complete admission`}</p>
        )}
      </div>
    ) },
  ];

  return (
    <>
      <PageHeader title="Fees" subtitle="Students with fees pending" />
      <ErrorBanner error={error} />

      {isOwner && totals && (
        <div className="mb-6 grid grid-cols-1 gap-4 md:grid-cols-3">
          <StatTile icon="wallet" tone="warn" label="Pending" value={formatINR(totals.pendingTotal)} />
          <StatTile icon="alert" tone="bad" label="Overdue" value={formatINR(totals.overdueTotal)} />
          <StatTile icon="fees" tone="ok" label="Received this month" value={formatINR(totals.collectedThisMonth)} />
        </div>
      )}

      <FilterBar>
        <div className="grid grid-cols-1 items-end gap-3 md:grid-cols-4">
          {isOwner && (
            <Field label="Centre">
              <Select value={centreId} onChange={(e) => { setCentreId(e.target.value); setBatchId(''); }}>
                <option value="">All centres</option>
                {centres.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
              </Select>
            </Field>
          )}
          <Field label="Batch">
            <Select value={batchId} onChange={(e) => setBatchId(e.target.value)}>
              <option value="">All batches</option>
              {batches.map((b) => <option key={b._id} value={b._id}>{b.name}</option>)}
            </Select>
          </Field>
          <Field label="Due by">
            <Select value={dueBy} onChange={(e) => setDueBy(e.target.value)}>
              <option value="">Any</option>
              <option value="week">This week</option>
              <option value="month">End of this month</option>
            </Select>
          </Field>
          <Checkbox
            className="h-10"
            label="Overdue only"
            checked={overdueOnly}
            onChange={(e) => setOverdueOnly(e.target.checked)}
          />
        </div>
      </FilterBar>

      {!dues ? <Spinner /> : dues.length === 0 && !filtered ? (
        <EmptyState icon="checkCircle" title="No pending fees." />
      ) : (
        <Card flush>
          <Table
            columns={columns}
            rows={dues.map((r) => ({ ...r, id: r.feeId }))}
            empty={filtered ? 'No students match these filters.' : 'No pending fees.'}
          />
        </Card>
      )}
    </>
  );
}

function FeesPage() {
  return (
    <RequireRole roles={['superadmin', 'staff']}>
      <FeesContent />
    </RequireRole>
  );
}

export default function CoachingPage() {
  return <Shell><FeesPage /></Shell>;
}
