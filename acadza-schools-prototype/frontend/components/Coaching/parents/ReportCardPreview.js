import { Card, Table } from '@components/Coaching/ui';
import { StatTile } from '@components/Coaching/dashboard/StatTile';
import { percentText } from '../../../coaching/utils/teaching';
import { formatDate } from '../../../coaching/utils/format';

const pct = (p) => (p === null || p === undefined ? '-' : `${p}%`);

const TEST_COLUMNS = [
  { key: 'date', label: 'Date', render: (t) => formatDate(t.date) },
  { key: 'name', label: 'Test', render: (t) => t.name },
  { key: 'subject', label: 'Subject', render: (t) => t.subject },
  { key: 'marks', label: 'Marks', align: 'right', render: (t) => (t.marks === null ? 'Absent' : `${t.marks} / ${t.maxMarks}`) },
  { key: 'percent', label: '%', align: 'right', render: (t) => pct(t.percent) },
];

const SUBJECT_COLUMNS = [
  { key: 'subject', label: 'Subject', render: (s) => s.subject },
  { key: 'average', label: 'Average', align: 'right', render: (s) => pct(s.percent) },
  { key: 'sat', label: 'Tests sat', align: 'right', render: (s) => `${s.sat} of ${s.tests}` },
];

// The report card as staff see it on screen. The PDF is downloaded separately.
export function ReportCardPreview({ reportCard: r }) {
  const testRows = r.tests.map((t, i) => ({ ...t, id: i }));
  const subjectRows = r.subjects.map((s) => ({ ...s, id: s.subject }));

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatTile label="Attendance" value={percentText(r.attendance.percent)} hint={`${r.attendance.attended} / ${r.attendance.sessions} classes`} icon="calendar" />
        <StatTile label="Tests" value={r.tests.length} icon="edit" tone="info" />
        <StatTile label="Overall" value={pct(r.overall.percent)} icon="trend" tone="ok" />
        <StatTile label="Remark" value={r.remark ? 'Written' : 'None'} icon="user" tone="warn" />
      </div>
      <Card title="Tests" flush>
        <Table columns={TEST_COLUMNS} rows={testRows} empty="No tests this month." />
      </Card>
      <Card title="Subject averages" flush>
        <Table columns={SUBJECT_COLUMNS} rows={subjectRows} empty="No marks this month." />
      </Card>
      <Card title="Teacher's remark">
        {r.remark ? (
          <>
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-black">{r.remark.text}</p>
            <p className="mt-2 text-xs text-muted">{`Written by ${r.remark.by?.name || 'teacher'}`}</p>
          </>
        ) : (
          <p className="text-sm text-muted">No remark written for this month.</p>
        )}
      </Card>
    </div>
  );
}
