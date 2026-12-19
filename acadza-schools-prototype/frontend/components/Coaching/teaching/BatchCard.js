import Link from '@components/Coaching/Link';
import { Badge, ButtonLink } from '@components/Coaching/ui';
import { scheduleLabel } from '../../../coaching/utils/teaching';

// The card opens the batch dashboard. On a class day with no attendance yet, a separate button (a sibling link, so both stay tappable) goes straight to it.
export function BatchCard({ batch, showCentre }) {
  const base = `/teaching/batches/${batch._id}`;
  const schedule = scheduleLabel(batch.schedule) || 'No schedule';
  const needsAttendance = batch.classToday && !batch.attendanceTakenToday;
  return (
    <div className="flex flex-col rounded-lg border border-disabled bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)] transition-colors hover:border-primary/40">
      <Link href={base} className={`flex flex-1 flex-col gap-3 ${needsAttendance ? 'rounded-t-lg' : 'rounded-lg'} p-5 min-h-11 focus-visible:outline-none focus-visible:ring focus-visible:ring-primary/40`}>
        {batch.classToday && (
          <div className="flex flex-wrap gap-1.5">
            <Badge tone="brand" icon="calendar">Class today</Badge>
            {batch.attendanceTakenToday
              ? <Badge tone="ok" icon="check">Attendance taken</Badge>
              : <Badge tone="warn" icon="alert">Attendance not taken</Badge>}
          </div>
        )}
        <div>
          <p className="text-lg font-bold text-black">{batch.name}</p>
          <p className="mt-0.5 text-sm text-muted">{`${batch.course} · Class ${batch.grade} · ${batch.academicYear}`}</p>
          {showCentre && batch.centre?.name && <p className="mt-0.5 text-sm text-muted">{batch.centre.name}</p>}
        </div>
        <div className="mt-auto text-sm text-black">
          <p>{`${batch.studentCount} students`}</p>
          <p className="text-muted">{schedule}</p>
        </div>
      </Link>
      {needsAttendance && (
        <div className="border-t border-disabled p-4">
          <ButtonLink href={`${base}/attendance`} className="w-full min-h-11">Take attendance</ButtonLink>
        </div>
      )}
    </div>
  );
}
