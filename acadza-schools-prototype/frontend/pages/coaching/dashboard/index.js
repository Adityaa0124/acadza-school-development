import { useEffect, useState } from 'react';
import Link from '@components/Coaching/Link';
import { useSelector } from '../../../coaching/store/hooks';
import { RequireRole } from '@components/Coaching/RequireRole';
import { Badge, Card, ErrorBanner, Input, LINK, PageHeader, Select, Spinner, Table } from '@components/Coaching/ui';
import { StatTile } from '@components/Coaching/dashboard/StatTile';
import { ProgressCell } from '@components/Coaching/dashboard/ProgressCell';
import { Icon } from '@components/Coaching/Icon';
import { api } from '../../../coaching/services/endpoints';
import { batchLabel, currentAcademicYear, currentMonthIST, formatDate, formatINR } from '../../../coaching/utils/format';
import Shell from '@components/Coaching/Shell';

const QUICK_ACTIONS = [
  ['New admission', '/students/new', 'admission'],
  ['View students', '/students', 'students'],
  ['Fee records', '/fees', 'fees'],
  ['Set targets', '/targets', 'targets'],
];

function monthName(month) {
  return new Date(`${month}-01T00:00:00`).toLocaleString('en-GB', { month: 'long', year: 'numeric' });
}

function StillNeeded({ remaining, target }) {
  if (target === null || target === undefined) return <Link href="/targets" className={LINK}>Set a target</Link>;
  return <span className="font-semibold tabular-nums">{remaining}</span>;
}

// Large action tiles across the top, like the ManageBac+ workspace.
function QuickActions() {
  return (
    <nav aria-label="Quick actions" className="mb-6 grid grid-cols-2 gap-4 xl:grid-cols-4">
      {QUICK_ACTIONS.map(([label, href, icon]) => (
        <Link
          key={href}
          href={href}
          className="group flex items-center gap-4 rounded-lg border border-disabled bg-white px-5 py-4 shadow-[0_1px_2px_rgba(16,24,40,0.04)] transition-colors hover:border-primary/40 hover:bg-primary-8"
        >
          <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-primary-8 text-primary group-hover:bg-white">
            <Icon name={icon} className="h-[22px] w-[22px]" />
          </span>
          <span className="flex-1 font-semibold text-black">{label}</span>
          <Icon name="chevronRight" className="h-5 w-5 text-muted group-hover:text-primary" />
        </Link>
      ))}
    </nav>
  );
}

function Filters({ month, setMonth, centreId, setCentreId, centres }) {
  return (
    <div className="flex flex-wrap items-end gap-3">
      <label className="text-sm">
        <span className="mb-1.5 block font-semibold">Month</span>
        <Input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="w-44" />
      </label>
      <label className="text-sm">
        <span className="mb-1.5 block font-semibold">Centre</span>
        <Select value={centreId} onChange={(e) => setCentreId(e.target.value)} className="w-48">
          <option value="">All centres</option>
          {centres.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
        </Select>
      </label>
    </div>
  );
}

function DashboardContent() {
  const user = useSelector((s) => s.auth.user);
  const [month, setMonth] = useState(currentMonthIST());
  const [centreId, setCentreId] = useState('');
  const [centres, setCentres] = useState([]);
  const [data, setData] = useState(null);
  const [requests, setRequests] = useState([]);
  const [error, setError] = useState(null);

  useEffect(() => {
    api.listCentres().then((res) => setCentres(res.centres)).catch(setError);
    api.discountRequests().then((res) => setRequests(res.requests)).catch(setError);
  }, []);

  useEffect(() => {
    let active = true;
    setError(null);
    api.getDashboard({ month, centreId: centreId || undefined })
      .then((res) => { if (active) setData(res); })
      .catch((err) => { if (active) setError(err); });
    return () => { active = false; };
  }, [month, centreId]);

  if (!data) return <><PageHeader title="Dashboard" /><ErrorBanner error={error} />{!error && <Spinner />}</>;

  const { admissions, fees, byCentre, byBatch } = data;

  const progressColumns = [
    { key: 'progress', label: 'Admitted / target', render: (r) => <ProgressCell admitted={r.admitted} target={r.target} /> },
    { key: 'remaining', label: 'Still needed', align: 'right', render: (r) => <StillNeeded remaining={r.remaining} target={r.target} /> },
  ];

  return (
    <>
      <PageHeader
        eyebrow={new Date(`${data.today}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
        title={`Welcome, ${user?.name}!`}
        subtitle={`Academic year ${currentAcademicYear(data.today)} · ${monthName(month)}`}
        actions={<Filters month={month} setMonth={setMonth} centreId={centreId} setCentreId={setCentreId} centres={centres} />}
      />
      <ErrorBanner error={error} />

      <QuickActions />

      <div className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
        <StatTile
          icon="students"
          label="Admissions"
          value={admissions.target === null ? admissions.admitted : `${admissions.admitted} / ${admissions.target}`}
          hint={admissions.target === null ? 'No target set' : 'admitted / target'}
        />
        <StatTile
          icon="targets"
          label="Still needed"
          value={<StillNeeded remaining={admissions.remaining} target={admissions.target} />}
        />
        <StatTile
          icon="fees"
          tone="ok"
          label="Fee received"
          value={formatINR(fees.collectedThisMonth)}
          hint={`Today: ${formatINR(fees.collectedToday)}`}
        />
        <StatTile
          icon="wallet"
          tone={fees.overdueTotal > 0 ? 'bad' : 'warn'}
          label="Fee pending"
          value={formatINR(fees.pendingTotal)}
          hint={fees.overdueTotal > 0
            ? <span className="font-semibold text-red">Overdue: {formatINR(fees.overdueTotal)}</span>
            : `Overdue: ${formatINR(fees.overdueTotal)}`}
        />
        <StatTile
          icon="hourglass"
          tone="warn"
          label="Awaiting payment"
          value={fees.awaitingPaymentCount}
          hint="registered, nothing paid (not counted)"
        />
        <StatTile
          icon="hourglass"
          tone="warn"
          label="Part paid"
          value={fees.partPaidCount}
          hint="first instalment not complete (not counted)"
        />
      </div>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <Card title="Admissions by batch" icon="book" flush>
          <Table
            empty={<>No batches yet. Add one in <Link href="/setup" className={LINK}>Centres and batches</Link>.</>}
            columns={[
              { key: 'name', label: 'Batch', render: (r) => <Link href={`/batches/${r.batchId}`} className={LINK}>{batchLabel(r)}</Link> },
              { key: 'centreName', label: 'Centre', render: (r) => <span className="text-muted">{r.centreName}</span> },
              ...progressColumns,
            ]}
            rows={byBatch.map((r) => ({ ...r, id: r.batchId }))}
          />
        </Card>
        <Card title="Admissions by centre" icon="centres" flush>
          <Table
            empty={<>No centres yet. Add one in <Link href="/setup" className={LINK}>Centres and batches</Link>.</>}
            columns={[{ key: 'name', label: 'Centre', render: (r) => <span className="font-semibold">{r.name}</span> }, ...progressColumns]}
            rows={byCentre.map((r) => ({ ...r, id: r.centreId }))}
          />
        </Card>
      </div>

      {requests.length > 0 && (
        <Card
          className="mt-6"
          title="Discount requests"
          subtitle="Staff asked for these discounts. Open the student to approve or reject."
          icon="alert"
          actions={<Badge tone="warn">{requests.length} waiting</Badge>}
          flush
        >
          <Table
            columns={[
              { key: 'student', label: 'Student', render: (r) => (
                <div>
                  <p className="font-semibold">{r.student.name}</p>
                  <p className="text-xs text-muted">{r.student.regNo}</p>
                </div>
              ) },
              { key: 'batch', label: 'Batch', render: (r) => r.batch.name },
              { key: 'amount', label: 'Amount', align: 'right', render: (r) => formatINR(r.discount.amount) },
              { key: 'reason', label: 'Reason', render: (r) => r.discount.reason },
              { key: 'by', label: 'Requested by', render: (r) => r.discount.requestedBy.name },
              { key: 'date', label: 'Date', render: (r) => formatDate(r.discount.requestedAt) },
              { key: 'open', label: '', align: 'right', render: (r) => <Link href={`/students/${r.student._id}`} className={LINK}>Open</Link> },
            ]}
            rows={requests.map((r) => ({ ...r, id: r.feeId }))}
          />
        </Card>
      )}
    </>
  );
}

function DashboardPage() {
  return (
    <RequireRole roles={['superadmin']}>
      <DashboardContent />
    </RequireRole>
  );
}

export default function CoachingPage() {
  return <Shell><DashboardPage /></Shell>;
}
