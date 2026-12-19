import { Suspense, useEffect, useState } from 'react';
import Link from '@components/Coaching/Link';
import { useRouter, useSearchParams } from '../../../coaching/navigation';
import { useSelector } from '../../../coaching/store/hooks';
import { api } from '../../../coaching/services/endpoints';
import { Avatar, Button, ButtonLink, Card, EmptyState, ErrorBanner, Field, FilterBar, PageHeader, SearchInput, Select, Spinner, StatusBadge, Table } from '@components/Coaching/ui';
import { Icon } from '@components/Coaching/Icon';
import { academicYearOptions, batchLabel, formatINR, STATUS_LABEL } from '../../../coaching/utils/format';
import Shell from '@components/Coaching/Shell';

const LIMIT = 50;

function StudentsPage() {
  return (
    <Suspense fallback={<Spinner />}>
      <StudentsList />
    </Suspense>
  );
}

function StudentsList() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const role = useSelector((s) => s.auth.user.role);
  const isOwner = role === 'superadmin';

  const initialQ = searchParams.get('q') || '';
  const [qInput, setQInput] = useState(initialQ);
  const [q, setQ] = useState(initialQ);
  const [centreId, setCentreId] = useState('');
  const [academicYear, setAcademicYear] = useState('');
  const [batchId, setBatchId] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [centres, setCentres] = useState([]);
  const [batches, setBatches] = useState([]);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Search waits 300 ms after typing stops, and is kept in the URL as ?q=.
  useEffect(() => {
    const timer = setTimeout(() => { setQ(qInput.trim()); setPage(1); }, 300);
    return () => clearTimeout(timer);
  }, [qInput]);

  useEffect(() => {
    router.replace(q ? `/students?q=${encodeURIComponent(q)}` : '/students', { scroll: false });
  }, [q, router]);

  useEffect(() => {
    if (!isOwner) return undefined;
    let active = true;
    api.listCentres()
      .then((res) => { if (active) setCentres(res.centres); })
      .catch((e) => { if (active) setError(e); });
    return () => { active = false; };
  }, [isOwner]);

  useEffect(() => {
    let active = true;
    const query = {};
    if (academicYear) query.academicYear = academicYear;
    if (isOwner && centreId) query.centreId = centreId;
    api.listBatches(query)
      .then((res) => { if (active) setBatches(res.batches); })
      .catch((e) => { if (active) setError(e); });
    return () => { active = false; };
  }, [isOwner, centreId, academicYear]);

  useEffect(() => {
    let active = true;
    const query = { page, limit: LIMIT };
    if (q) query.q = q;
    if (isOwner && centreId) query.centreId = centreId;
    if (academicYear) query.academicYear = academicYear;
    if (batchId) query.batchId = batchId;
    if (status) query.status = status;
    setLoading(true);
    setError(null);
    api.listStudents(query)
      .then((res) => { if (active) setData(res); })
      .catch((e) => { if (active) setError(e); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [q, isOwner, centreId, academicYear, batchId, status, page]);

  // A new centre or year makes the chosen batch wrong, so clear it.
  const onScopeChange = (setter) => (e) => { setter(e.target.value); setBatchId(''); setPage(1); };
  const onFilterChange = (setter) => (e) => { setter(e.target.value); setPage(1); };

  const students = data?.students || [];
  const total = data?.total || 0;
  const from = (page - 1) * LIMIT + 1;
  const to = Math.min(page * LIMIT, total);
  const newUrl = /^\d{10}$/.test(q) ? `/students/new?phone=${q}` : '/students/new';


  const columns = [
    { key: 'regNo', label: 'Reg. no.', render: (r) => <span className="font-medium tabular-nums text-muted">{r.regNo}</span> },
    {
      key: 'name',
      label: 'Name',
      render: (r) => (
        <Link href={`/students/${r._id}`} className="flex items-center gap-3 font-semibold text-black hover:text-primary">
          <Avatar name={r.name} size="sm" />
          <span className="underline-offset-2 hover:underline">{r.name}</span>
        </Link>
      ),
    },
    { key: 'batch', label: 'Batch', render: (r) => r.batch?.name },
    ...(isOwner ? [{ key: 'centre', label: 'Centre', render: (r) => r.centre?.name }] : []),
    { key: 'parentPhone', label: 'Parent mobile', render: (r) => <span className="tabular-nums">{r.parentPhone}</span> },
    { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} overdue={r.isOverdue} /> },
    { key: 'pending', label: 'Pending', align: 'right', render: (r) => (
      <span className={r.pending > 0 ? 'font-semibold' : 'text-muted'}>{formatINR(r.pending)}</span>
    ) },
  ];

  return (
    <>
      <PageHeader
        title="Students"
        subtitle={data ? `${total} student${total === 1 ? '' : 's'}` : undefined}
        actions={<ButtonLink href="/students/new" icon="plus">New admission</ButtonLink>}
      />

      <FilterBar>
        <div className={`grid gap-3 md:grid-cols-2 ${isOwner ? 'xl:grid-cols-[2fr_1fr_1fr_1fr_1fr]' : 'xl:grid-cols-[2fr_1fr_1fr_1fr]'}`}>
          <Field label="Search">
            <SearchInput placeholder="Name, reg. no. or parent mobile" value={qInput}
              onChange={(e) => setQInput(e.target.value)} />
          </Field>
          {isOwner && (
            <Field label="Centre">
              <Select value={centreId} onChange={onScopeChange(setCentreId)}>
                <option value="">All centres</option>
                {centres.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
              </Select>
            </Field>
          )}
          <Field label="Academic year">
            <Select value={academicYear} onChange={onScopeChange(setAcademicYear)}>
              <option value="">All years</option>
              {academicYearOptions().map((y) => <option key={y} value={y}>{y}</option>)}
            </Select>
          </Field>
          <Field label="Batch">
            <Select value={batchId} onChange={onFilterChange(setBatchId)}>
              <option value="">All batches</option>
              {batches.map((b) => <option key={b._id} value={b._id}>{batchLabel(b)}</option>)}
            </Select>
          </Field>
          <Field label="Status">
            <Select value={status} onChange={onFilterChange(setStatus)}>
              <option value="">All</option>
              <option value="admitted">Admitted</option>
              <option value="awaiting_payment">{STATUS_LABEL.awaiting_payment}</option>
              <option value="part_paid_not_admitted">{STATUS_LABEL.part_paid_not_admitted}</option>
            </Select>
          </Field>
        </div>
      </FilterBar>

      <ErrorBanner error={error} />

      {loading ? <Spinner /> : data && students.length === 0 ? (
        <EmptyState
          icon="students"
          title="No student found"
          description={q ? `Nothing matches “${q}”. Check the spelling, or register a new student.` : 'Try other filters, or register a new student.'}
          action={<Button icon="plus" onClick={() => router.push(newUrl)}>Register a new student</Button>}
        />
      ) : data && (
        <Card flush>
          <Table columns={columns} rows={students} />
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-disabled px-6 py-3 text-sm">
            <span className="text-muted">Showing <span className="font-semibold text-black">{from}–{to}</span> of <span className="font-semibold text-black">{total}</span></span>
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" icon="chevronLeft" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
              <Button variant="secondary" size="sm" disabled={to >= total} onClick={() => setPage((p) => p + 1)}>
                Next
                <Icon name="chevronRight" className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </Card>
      )}
    </>
  );
}

export default function CoachingPage() {
  return <Shell><StudentsPage /></Shell>;
}
