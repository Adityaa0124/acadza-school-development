import { useEffect, useState } from 'react';
import { useSelector } from '../../../coaching/store/hooks';
import { api } from '../../../coaching/services/endpoints';
import { Alert, EmptyState, ErrorBanner, Field, PageHeader, Select, Spinner } from '@components/Coaching/ui';
import { RequireRole } from '@components/Coaching/RequireRole';
import { StatTile } from '@components/Coaching/dashboard/StatTile';
import { BatchCard } from '@components/Coaching/teaching/BatchCard';
import { greeting } from '../../../coaching/utils/teaching';
import Shell from '@components/Coaching/Shell';

function TeachingPage() {
  return (
    <RequireRole roles={['superadmin', 'staff', 'teacher']}>
      <BatchList />
    </RequireRole>
  );
}

function BatchList() {
  const user = useSelector((s) => s.auth.user);
  const isTeacher = user.role === 'teacher';
  const isOwner = user.role === 'superadmin';

  const [centres, setCentres] = useState([]);
  const [centreId, setCentreId] = useState('');
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!isOwner) return;
    api.listCentres().then((res) => setCentres(res.centres)).catch(() => {});
  }, [isOwner]);

  useEffect(() => {
    let active = true;
    setData(null);
    setError(null);
    api.teachingBatches(centreId ? { centreId } : undefined)
      .then((res) => { if (active) setData(res); })
      .catch((e) => { if (active) setError(e); });
    return () => { active = false; };
  }, [centreId]);

  const batches = data?.batches || [];
  const title = isTeacher ? `${greeting()}, ${user.name}` : 'Classes';
  const subtitle = isTeacher ? 'My batches' : 'Attendance, syllabus and marks for each batch';

  return (
    <div>
      <PageHeader title={title} subtitle={subtitle} />
      {isOwner && (
        <div className="mb-5 max-w-xs">
          <Field label="Centre">
            <Select value={centreId} onChange={(e) => setCentreId(e.target.value)}>
              <option value="">All centres</option>
              {centres.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
            </Select>
          </Field>
        </div>
      )}
      <ErrorBanner error={error} />
      {!data && !error && <Spinner />}
      {data && (
        <>
          <div className="mb-6 grid grid-cols-2 gap-4">
            <StatTile label={isTeacher ? 'My batches' : 'Batches'} value={batches.length} icon="book" />
            <StatTile label="Classes today" value={batches.filter((b) => b.classToday).length} icon="calendar" tone="ok" />
          </div>
          {data.truncated && <Alert tone="info" className="mb-4">Showing the first 100 batches.</Alert>}
          {batches.length === 0 ? (
            <EmptyState
              icon="book"
              title={isTeacher ? 'No batches are assigned to you yet.' : 'No batches yet.'}
              description={isTeacher ? 'Ask the owner to set you as the teacher of a batch.' : undefined}
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {batches.map((b) => <BatchCard key={b._id} batch={b} showCentre={!isTeacher} />)}
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default function CoachingPage() {
  return <Shell><TeachingPage /></Shell>;
}
