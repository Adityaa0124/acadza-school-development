import { useEffect, useState } from 'react';
import Link from '@components/Coaching/Link';
import { useParams, useRouter } from '../../../../../../coaching/navigation';
import { api } from '../../../../../../coaching/services/endpoints';
import { BackLink, Button, ButtonLink, EmptyState, ErrorBanner, PageHeader, Spinner, Badge } from '@components/Coaching/ui';
import BatchNav from '@components/Coaching/teaching/BatchNav';
import { addDaysISO, formatDate, todayIST } from '../../../../../../coaching/utils/format';
import Shell from '@components/Coaching/Shell';

const RANGE_DAYS = 92; // the API lists at most 92 days at a time

function TestsListPage() {
  const { id: batchId } = useParams();
  const router = useRouter();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const today = todayIST();
  const [to, setTo] = useState(today);
  const from = addDaysISO(to, 1 - RANGE_DAYS);

  useEffect(() => {
    let active = true;
    setData(null);
    api.listTests(batchId, from, to)
      .then((res) => { if (active) setData(res); })
      .catch((e) => { if (active) setError(e); });
    return () => { active = false; };
  }, [batchId, from, to]);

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

  const { batch, tests } = data;

  return (
    <div>
      <BackLink href={`/teaching/batches/${batchId}`} label={batch.name} />
      <BatchNav batchId={batchId} />
      <PageHeader
        title="Tests and marks"
        subtitle={batch.name}
        actions={<ButtonLink href={`/teaching/batches/${batchId}/tests/new`} icon="plus" className="min-h-11">Add test</ButtonLink>}
      />

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <Button variant="secondary" className="min-h-11" onClick={() => setTo(addDaysISO(from, -1))}>‹ Older tests</Button>
        <p className="min-w-[12rem] flex-1 text-center text-sm font-semibold text-black">{`${formatDate(from)} – ${formatDate(to)}`}</p>
        <Button variant="secondary" className="min-h-11" disabled={to >= today} onClick={() => setTo(addDaysISO(to, RANGE_DAYS) > today ? today : addDaysISO(to, RANGE_DAYS))}>Newer tests ›</Button>
      </div>

      {tests.length === 0 ? (
        <EmptyState title={to >= today ? 'No tests in these dates. Add a test, or look at older tests.' : 'No tests in these dates.'} />
      ) : (
        <ul className="space-y-3">
          {tests.map((t) => (
            <li key={t._id}>
              <Link
                href={`/teaching/tests/${t._id}`}
                className="block rounded-lg border border-disabled bg-white px-5 py-4 shadow-[0_1px_2px_rgba(16,24,40,0.04)] transition-colors hover:border-primary/40 sm:px-6"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-black">{t.name}</p>
                    <p className="mt-0.5 text-sm text-muted">{`${t.subject} · ${formatDate(t.date)}`}</p>
                  </div>
                  <Badge tone="brand">{`Max ${t.maxMarks}`}</Badge>
                </div>
                <p className="mt-3 text-sm text-black tabular-nums">{`${t.entered} entered · ${t.absent} absent`}</p>
                <p className="mt-1 text-sm text-muted tabular-nums">{`Class average ${t.average === null || t.average === undefined ? '-' : `${t.average}%`}`}</p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function CoachingPage() {
  return <Shell><TestsListPage /></Shell>;
}
