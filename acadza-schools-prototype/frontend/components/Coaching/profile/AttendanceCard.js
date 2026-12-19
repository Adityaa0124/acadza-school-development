import { useEffect, useState } from 'react';
import { api } from '../../../coaching/services/endpoints';
import { Card, ErrorBanner, Spinner } from '@components/Coaching/ui';
import { percentText } from '../../../coaching/utils/teaching';
import { monthLabel } from '../../../coaching/utils/format';

export function AttendanceCard({ studentId, academicYear }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    api.studentAttendance(studentId, academicYear)
      .then((res) => { if (active) setData(res); })
      .catch((err) => { if (active) setError(err); });
    return () => { active = false; };
  }, [studentId, academicYear]);

  return (
    <Card title="Attendance" icon="calendar" subtitle={academicYear}>
      {error && <ErrorBanner error={error} />}
      {!error && !data && <Spinner />}
      {data && data.summary.sessions === 0 && (
        <p className="text-sm text-muted">No classes marked yet this year.</p>
      )}
      {data && data.summary.sessions > 0 && (
        <>
          <p className="text-[36px] font-bold leading-none tracking-tight text-black">{percentText(data.summary.percent)}</p>
          <p className="mt-2 text-sm text-black">{`${data.summary.attended} of ${data.summary.sessions} classes attended`}</p>
          <p className="mt-1 text-xs text-muted">{`Present ${data.summary.present} · Late ${data.summary.late} · Absent ${data.summary.absent}`}</p>
          <ul className="mt-5 divide-y divide-disabled border-t border-disabled">
            {[...data.months].reverse().map((m) => (
              <li key={m.month} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                <span className="text-black">{monthLabel(m.month)}</span>
                <span className="tabular-nums text-muted">{`${m.attended}/${m.sessions}`}</span>
                <span className="w-16 text-right font-semibold tabular-nums text-black">{percentText(m.percent)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}
