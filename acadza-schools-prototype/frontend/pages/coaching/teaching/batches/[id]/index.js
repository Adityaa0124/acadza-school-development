import { useEffect, useState } from 'react';
import Link from '@components/Coaching/Link';
import { useParams } from '../../../../../coaching/navigation';
import { api } from '../../../../../coaching/services/endpoints';
import { BackLink, Card, EmptyState, ErrorBanner, PageHeader, Spinner, ButtonLink } from '@components/Coaching/ui';
import { Icon } from '@components/Coaching/Icon';
import { formatDate, todayIST } from '../../../../../coaching/utils/format';
import { scheduleLabel } from '../../../../../coaching/utils/teaching';
import Shell from '@components/Coaching/Shell';

function BatchOverviewPage() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    api.teachingBatch(id, todayIST())
      .then((res) => { if (active) setData(res); })
      .catch((e) => { if (active) setError(e); });
    return () => { active = false; };
  }, [id]);

  if (error?.status === 404) {
    return (
      <EmptyState
        icon="lock"
        title="This batch is not available to you."
        action={<ButtonLink href="/teaching" variant="secondary">Back to classes</ButtonLink>}
      />
    );
  }
  if (error) return <ErrorBanner error={error} />;
  if (!data) return <Spinner />;

  const { batch, students, attendance, week, recentTests } = data;
  const latest = recentTests?.[0];
  const base = `/teaching/batches/${id}`;
  const tiles = [
    {
      href: `${base}/attendance`, icon: 'calendar', title: 'Attendance',
      line: attendance.taken ? `Today: ${attendance.present} present, ${attendance.absent} absent` : 'Not taken today',
    },
    {
      href: `${base}/syllabus`, icon: 'book', title: 'Syllabus',
      line: week.syllabusEntered ? 'This week: entered' : 'This week: not entered',
    },
    {
      href: `${base}/tests`, icon: 'edit', title: 'Tests and marks',
      line: latest ? `${latest.name} · ${formatDate(latest.date)}` : 'No tests yet',
    },
    { href: `${base}/remarks`, icon: 'user', title: 'Monthly remarks', line: 'For report cards' },
  ];

  return (
    <div>
      <BackLink href="/teaching" label="My batches" />
      <PageHeader
        title={batch.name}
        subtitle={[batch.centre?.name, scheduleLabel(batch.schedule), `${students.length} students`].filter(Boolean).join(' · ')}
      />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {tiles.map((t) => (
          <Link
            key={t.title}
            href={t.href}
            className="flex min-h-11 flex-col gap-3 rounded-lg border border-disabled bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)] transition-colors hover:border-primary/40 focus-visible:outline-none focus-visible:ring focus-visible:ring-primary/40"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-md bg-primary-8 text-primary">
              <Icon name={t.icon} className="h-[18px] w-[18px]" />
            </span>
            <span>
              <span className="block font-bold text-black">{t.title}</span>
              <span className="mt-0.5 block text-sm text-muted">{t.line}</span>
            </span>
          </Link>
        ))}
      </div>
      <Card title="Students" subtitle={`${students.length} students`} flush>
        {students.length === 0 ? (
          <p className="px-6 py-10 text-center text-sm text-muted">No admitted students in this batch yet.</p>
        ) : (
          <ul>
            {students.map((s) => (
              <li key={s._id} className="flex items-center justify-between gap-3 border-b border-disabled px-6 py-3 last:border-0">
                <span className="font-semibold text-black">{s.name}</span>
                <span className="text-xs text-muted">{s.regNo}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

export default function CoachingPage() {
  return <Shell><BatchOverviewPage /></Shell>;
}
