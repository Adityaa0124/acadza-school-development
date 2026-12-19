import { Suspense, useEffect, useRef, useState } from 'react';
import { useParams, useRouter, useSearchParams } from '../../../../../../coaching/navigation';
import { api } from '../../../../../../coaching/services/endpoints';
import { Alert, BackLink, Button, Card, EmptyState, ErrorBanner, Spinner } from '@components/Coaching/ui';
import BatchNav from '@components/Coaching/teaching/BatchNav';
import { AttendanceRow } from '@components/Coaching/teaching/AttendanceRow';
import { StickySaveBar } from '@components/Coaching/teaching/StickySaveBar';
import { DateStepper } from '@components/Coaching/teaching/DateStepper';
import { countStatuses } from '../../../../../../coaching/utils/teaching';
import { formatDate, todayIST } from '../../../../../../coaching/utils/format';
import Shell from '@components/Coaching/Shell';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function timeIST(iso) {
  return new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
}

function savedBy(session) {
  if (!session) return null;
  const name = session.updatedBy?.name || session.takenBy?.name || 'staff';
  const at = session.updatedAt || session.takenAt;
  return at ? `${name} at ${timeIST(at)}` : name;
}

function MarkAttendancePage() {
  return (
    <Suspense fallback={<Spinner />}>
      <MarkAttendance />
    </Suspense>
  );
}

function MarkAttendance() {
  const { id: batchId } = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const today = todayIST();
  const requested = searchParams.get('date');
  const date = requested && DATE_RE.test(requested) && requested <= today ? requested : today;

  const [data, setData] = useState(null);
  const [rows, setRows] = useState([]);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const [saved, setSaved] = useState(null);
  const [dirty, setDirty] = useState(false);
  const shownDate = useRef(date);
  useEffect(() => { shownDate.current = date; }, [date]);

  useEffect(() => {
    let active = true;
    setData(null);
    setError(null);
    setSaved(null);
    setSaveError(null);
    setDirty(false);
    api.getAttendance(batchId, date)
      .then((res) => { if (active) { setData(res); setRows(res.rows); } })
      .catch((e) => { if (active) setError(e); });
    return () => { active = false; };
  }, [batchId, date]);

  // Warn before leaving with unsaved taps.
  useEffect(() => {
    if (!dirty) return undefined;
    window.onbeforeunload = (e) => { e.preventDefault(); e.returnValue = ''; };
    return () => { window.onbeforeunload = null; };
  }, [dirty]);

  if (error?.status === 404) {
    return (
      <EmptyState
        icon="lock"
        title="This batch is not available to you."
        action={<Button variant="secondary" onClick={() => router.push('/teaching')}>Back to classes</Button>}
      />
    );
  }
  if (error) return <ErrorBanner error={error} />;
  if (!data) return <Spinner />;

  const base = `/teaching/batches/${batchId}`;
  const canEdit = data.canEdit;
  const required = rows.filter((r) => !r.leftBatch);
  const counts = countStatuses(required);
  const pending = counts.total - counts.marked;

  const setDate = (next) => router.replace(`${base}/attendance?date=${next > today ? today : next}`, { scroll: false });

  const setStatus = (studentId, code) => {
    setRows((rs) => rs.map((r) => (r.studentId === studentId ? { ...r, status: code } : r)));
    setDirty(true);
  };

  const markAllPresent = () => {
    setRows((rs) => rs.map((r) => (r.leftBatch || r.status ? r : { ...r, status: 'P' })));
    setDirty(true);
  };

  const save = async () => {
    setSaving(true);
    setSaveError(null);
    setSaved(null);
    try {
      const records = rows.filter((r) => r.status).map((r) => ({ studentId: r.studentId, status: r.status }));
      const res = await api.saveAttendance({ batchId, date, records });
      if (shownDate.current !== date) return; // another day is on screen now
      setData(res);
      setRows(res.rows);
      setDirty(false);
      setSaved(countStatuses(res.rows.filter((r) => !r.leftBatch)));
    } catch (e) {
      setSaveError(e);
    } finally {
      setSaving(false);
    }
  };

  const { batch, session } = data;
  const lastSaved = savedBy(session);
  const detailMessages = (saveError?.details || []).map((d) => (typeof d === 'string' ? d : d.message)).filter(Boolean);

  return (
    <div>
      <BackLink href={base} label={batch.name} />
      <BatchNav batchId={batchId} />
      <div className="mb-6">
        <h1 className="text-[28px] font-bold leading-tight tracking-tight text-black">Mark attendance</h1>
        <p className="mt-1.5 text-sm text-muted">{`${batch.name} · ${date === today ? 'Today, ' : ''}${formatDate(date)}`}</p>
      </div>

      <div className="mb-5">
        <DateStepper date={date} today={today} onChange={setDate} disabled={saving} />
      </div>

      {!canEdit && (
        <Alert tone="info" className="mb-4">
          You can change attendance only for the last 7 days. Ask the owner to change older days.
        </Alert>
      )}
      <ErrorBanner error={saveError && !detailMessages.length ? saveError : null} />
      {detailMessages.length > 0 && (
        <Alert tone="bad" role="alert" title={saveError.message} className="mb-4">
          <ul className="list-disc pl-5">{detailMessages.map((m) => <li key={m}>{m}</li>)}</ul>
        </Alert>
      )}
      {saved && (
        <Alert tone="ok" title="Attendance saved" className="mb-4">
          {`Present ${saved.present} · Absent ${saved.absent} · Late ${saved.late}`}
          {savedBy(data.session) && <span className="block">{`Saved by ${savedBy(data.session)}`}</span>}
        </Alert>
      )}
      {!saved && lastSaved && <p className="mb-3 text-sm text-muted">{`Last saved by ${lastSaved}`}</p>}

      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Counter label="Students" value={counts.total} />
        <Counter label="Marked" value={counts.marked} />
        <Counter label="Present" value={counts.present} tone="text-green" />
        <Counter label="Absent" value={counts.absent} tone="text-red" />
        {counts.late > 0 && <Counter label="Late" value={counts.late} tone="text-secondary" />}
      </div>

      <div className="mb-4">
        <Button variant="secondary" className="min-h-11" onClick={markAllPresent} disabled={!canEdit || saving || pending === 0}>
          Mark all present
        </Button>
      </div>

      <Card flush className="pb-20 sm:pb-0">
        {rows.length === 0 ? (
          <p className="px-6 py-10 text-center text-sm text-muted">No admitted students in this batch yet.</p>
        ) : (
          <ul>
            {rows.map((row) => (
              <AttendanceRow
                key={row.studentId}
                row={row}
                disabled={!canEdit || saving}
                onChange={(code) => setStatus(row.studentId, code)}
              />
            ))}
          </ul>
        )}
        <StickySaveBar
          marked={counts.marked}
          total={counts.total}
          label={session ? 'Save changes' : 'Save attendance'}
          disabled={!canEdit || saving || pending > 0 || counts.total === 0}
          saving={saving}
          onSave={save}
        />
      </Card>
    </div>
  );
}

function Counter({ label, value, tone = 'text-black' }) {
  return (
    <div className="rounded-lg border border-disabled bg-white px-4 py-3 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</p>
      <p className={`mt-1 text-2xl font-bold tabular-nums ${tone}`}>{value}</p>
    </div>
  );
}

export default function CoachingPage() {
  return <Shell><MarkAttendancePage /></Shell>;
}
