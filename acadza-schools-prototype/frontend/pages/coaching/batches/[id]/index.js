import { useEffect, useState } from 'react';
import Link from '@components/Coaching/Link';
import { useParams } from '../../../../coaching/navigation';
import { useSelector } from '../../../../coaching/store/hooks';
import { Avatar, ButtonLink, Card, EmptyState, ErrorBanner, LINK, PageHeader, Spinner, StatusBadge, Table } from '@components/Coaching/ui';
import { StatTile } from '@components/Coaching/dashboard/StatTile';
import { api } from '../../../../coaching/services/endpoints';
import { currentMonthIST, formatINR } from '../../../../coaching/utils/format';
import { scheduleLabel } from '../../../../coaching/utils/teaching';
import Shell from '@components/Coaching/Shell';

function BatchPage() {
  const { id } = useParams();
  const isOwner = useSelector((s) => s.auth.user?.role) === 'superadmin';
  const [batch, setBatch] = useState(null);
  const [students, setStudents] = useState(null);
  const [target, setTarget] = useState(null);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    setError(null);
    api.getBatch(id)
      .then((res) => { if (active) setBatch(res.batch); })
      .catch((err) => {
        if (!active) return;
        if (err.code === 'NOT_FOUND') setNotFound(true);
        else setError(err);
      });
    api.listStudents({ batchId: id, limit: 100 })
      .then((res) => { if (active) setStudents(res.students); })
      .catch((err) => { if (active) setError(err); });
    return () => { active = false; };
  }, [id]);

  useEffect(() => {
    if (!isOwner || !batch) return undefined;
    let active = true;
    api.getDashboard({ month: currentMonthIST(), centreId: batch.centreId })
      .then((res) => { if (active) setTarget(res.byBatch.find((r) => r.batchId === id) || null); })
      .catch((err) => { if (active) setError(err); });
    return () => { active = false; };
  }, [isOwner, batch, id]);

  if (notFound) return <EmptyState icon="book" title="Batch not found" />;
  if (!batch) return <><ErrorBanner error={error} />{!error && <Spinner />}</>;

  const schedule = scheduleLabel(batch.schedule) || 'No schedule';
  const columns = [
    { key: 'regNo', label: 'Reg. no. · Name', render: (r) => (
      <Link href={`/students/${r._id}`} className="group flex items-center gap-3">
        <Avatar name={r.name} size="sm" />
        <span>
          <span className="block text-xs tabular-nums text-muted">{r.regNo}</span>
          <span className="font-semibold text-black underline-offset-2 group-hover:text-primary group-hover:underline">{r.name}</span>
        </span>
      </Link>
    ) },
    { key: 'parentPhone', label: 'Parent mobile', render: (r) => <span className="tabular-nums">{r.parentPhone}</span> },
    { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} overdue={r.isOverdue} /> },
    { key: 'pending', label: 'Pending', align: 'right', render: (r) => formatINR(r.pending) },
  ];
  const setTargetLink = <Link href="/targets" className={`text-base ${LINK}`}>Set a target</Link>;

  return (
    <>
      <PageHeader
        back={isOwner ? { href: '/dashboard', label: 'Back to dashboard' } : { href: '/students', label: 'Students' }}
        eyebrow={batch.centre.name}
        title={batch.name}
        subtitle={`Teacher: ${batch.teacher?.name || '-'} · ${schedule} · Course fee ${formatINR(batch.standardFee)} · ${batch.academicYear}`}
        actions={<ButtonLink href={`/teaching/batches/${id}`} variant="secondary" icon="book">Class records</ButtonLink>}
      />
      <ErrorBanner error={error} />

      <div className={`mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 ${isOwner ? 'xl:grid-cols-4' : ''}`}>
        <StatTile icon="students" label="Students now" value={batch.studentCount} />
        <StatTile icon="check" tone="ok" label="Admissions counted here" value={batch.admittedCount} />
        {isOwner && (
          <>
            <StatTile icon="targets" label="Target this month" value={target?.target ?? setTargetLink} />
            <StatTile icon="trend" tone="warn" label="Still needed" value={target?.remaining ?? setTargetLink} />
          </>
        )}
      </div>

      {!students ? <Spinner /> : students.length === 0 ? (
        <EmptyState icon="students" title="No students in this batch yet." />
      ) : (
        <Card title="Students" icon="students" flush>
          <Table columns={columns} rows={students.map((r) => ({ ...r, id: r._id }))} empty="No students in this batch yet." />
        </Card>
      )}
    </>
  );
}

export default function CoachingPage() {
  return <Shell><BatchPage /></Shell>;
}
