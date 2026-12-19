import { newRequestId } from '../../../coaching/utils/requestId';
import { Suspense, useEffect, useState } from 'react';
import Link from '@components/Coaching/Link';
import { useRouter, useSearchParams } from '../../../coaching/navigation';
import { api } from '../../../coaching/services/endpoints';
import { Alert, Badge, Button, Card, EmptyState, ErrorBanner, Field, LINK, PageHeader, Select, Spinner, Table, Tabs } from '@components/Coaching/ui';
import { RequireRole } from '@components/Coaching/RequireRole';
import { StatTile } from '@components/Coaching/dashboard/StatTile';
import { WeekPicker } from '@components/Coaching/teaching/WeekPicker';
import { MonthPicker } from '@components/Coaching/teaching/MonthPicker';
import { MessagePreview, LogStatus } from '@components/Coaching/parents/MessagePreview';
import { SendButtons } from '@components/Coaching/parents/SendButtons';
import { StatusList } from '@components/Coaching/parents/StatusList';
import { firstNotSent, mondayOfISO, percentText, previousMonth } from '../../../coaching/utils/teaching';
import { batchLabel, currentMonthIST, todayIST } from '../../../coaching/utils/format';
import Shell from '@components/Coaching/Shell';

const TABS = [{ id: 'weekly', label: 'Weekly message' }, { id: 'reports', label: 'Report cards' }];
const MONTH_RE = /^\d{4}-\d{2}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function countItems(items) {
  const c = { total: items.length, sent: 0, failed: 0, notSent: 0 };
  for (const it of items) {
    const status = it.lastLog?.status;
    if (status === 'sent') c.sent += 1;
    else if (status === 'failed') c.failed += 1;
    else c.notSent += 1;
  }
  return c;
}

// Next parent after `from` who is not sent yet (wraps round). -1 when none is left.
function nextNotSent(items, from) {
  for (let k = 1; k < items.length; k += 1) {
    const i = (from + k) % items.length;
    if (!items[i].lastLog) return i;
  }
  return -1;
}

function Counters({ counts }) {
  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      <StatTile label="Total" value={counts.total} icon="students" />
      <StatTile label="Sent" value={counts.sent} icon="check" tone="ok" />
      <StatTile label="Could not send" value={counts.failed} icon="alert" tone="bad" />
      <StatTile label="Not sent" value={counts.notSent} icon="clock" tone="warn" />
    </div>
  );
}

const REPORT_COLUMNS = [
  {
    key: 'name',
    label: 'Student',
    render: (s) => (
      <>
        <p className="font-semibold text-black">{s.name}</p>
        <p className="text-xs text-muted">{s.regNo}</p>
      </>
    ),
  },
  { key: 'attendance', label: 'Attendance', render: (s) => percentText(s.attendancePercent) },
  { key: 'tests', label: 'Tests', render: (s) => `${s.testsSat}/${s.testsTotal} tests` },
  {
    key: 'remark',
    label: 'Remark',
    render: (s) => (s.hasRemark ? <Badge>Remark written</Badge> : <Badge tone="warn">No remark yet</Badge>),
  },
  { key: 'status', label: 'Status', render: (s) => <LogStatus log={s.lastLog} /> },
];

function ParentUpdatesPage() {
  return (
    <RequireRole roles={['superadmin', 'staff']}>
      <Suspense fallback={<Spinner />}>
        <ParentUpdates />
      </Suspense>
    </RequireRole>
  );
}

function ParentUpdates() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const thisWeek = mondayOfISO(todayIST());
  const thisMonth = currentMonthIST();

  const tab = searchParams.get('tab') === 'reports' ? 'reports' : 'weekly';
  const weekParam = searchParams.get('week');
  const week = DATE_RE.test(weekParam || '') && weekParam <= thisWeek ? mondayOfISO(weekParam) : thisWeek;
  const monthParam = searchParams.get('month');
  const month = MONTH_RE.test(monthParam || '') && monthParam <= thisMonth ? monthParam : previousMonth(thisMonth);

  const [batches, setBatches] = useState(null);
  const [batchError, setBatchError] = useState(null);
  const [weekly, setWeekly] = useState(null);
  const [weeklyError, setWeeklyError] = useState(null);
  const [current, setCurrent] = useState(0);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const [reports, setReports] = useState(null);
  const [reportsError, setReportsError] = useState(null);

  const batchId = searchParams.get('batchId') || batches?.[0]?._id || '';
  const items = weekly?.items ?? [];
  const item = items[current];

  function go(patch) {
    const params = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(patch)) params.set(key, value);
    router.replace(`/parent-updates?${params.toString()}`);
  }

  useEffect(() => {
    api.teachingBatches().then((res) => setBatches(res.batches)).catch((e) => setBatchError(e));
  }, []);

  useEffect(() => {
    if (tab !== 'weekly' || !batchId) return undefined;
    let active = true;
    setWeekly(null);
    setWeeklyError(null);
    setCurrent(0);
    setSaveError(null);
    api.weeklyUpdates(batchId, week)
      .then((res) => { if (active) { setWeekly(res); setCurrent(firstNotSent(res.items)); } })
      .catch((e) => { if (active) setWeeklyError(e); });
    return () => { active = false; };
  }, [tab, batchId, week]);

  useEffect(() => {
    if (tab !== 'reports' || !batchId) return undefined;
    let active = true;
    setReports(null);
    setReportsError(null);
    api.listReportCards(batchId, month)
      .then((res) => { if (active) setReports(res); })
      .catch((e) => { if (active) setReportsError(e); });
    return () => { active = false; };
  }, [tab, batchId, month]);

  // Left and right arrows move through the parents, unless focus is in a form field.
  const total = items.length;
  useEffect(() => {
    if (tab !== 'weekly' || !total) return undefined;
    const onKey = (e) => {
      if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
      if (e.key === 'ArrowLeft') setCurrent((c) => Math.max(0, c - 1));
      if (e.key === 'ArrowRight') setCurrent((c) => Math.min(total - 1, c + 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tab, total]);

  async function logWeekly(status, note) {
    setSaving(true);
    setSaveError(null);
    try {
      const res = await api.logMessage({
        kind: 'weekly',
        studentId: item.studentId,
        batchId: weekly.batch._id,
        period: weekly.week.start,
        status,
        note: note || undefined,
        requestId: newRequestId(),
      });
      const nextItems = items.map((it, i) => (i === current ? { ...it, lastLog: res.log } : it));
      setWeekly({ ...weekly, items: nextItems });
      const next = nextNotSent(nextItems, current);
      if (next >= 0) setCurrent(next);
    } catch (e) {
      setSaveError(e);
    } finally {
      setSaving(false);
    }
  }

  const weeklyView = (
    <>
      <div className="mb-5">
        <WeekPicker value={week} max={thisWeek} onChange={(w) => go({ week: w })} />
      </div>
      <ErrorBanner error={weeklyError} />
      {!weekly && !weeklyError && <Spinner />}
      {weekly && items.length === 0 && <EmptyState icon="students" title="No students in this batch for this week." />}
      {weekly && items.length > 0 && (
        <div className="space-y-5">
          <Counters counts={countItems(items)} />
          <ErrorBanner error={saveError} />
          <MessagePreview item={item} index={current} total={items.length} batchName={weekly.batch.name} />
          <Card>
            <div className="flex items-center justify-between gap-3">
              <Button variant="secondary" className="min-h-11" disabled={current === 0} onClick={() => setCurrent(current - 1)}>‹ Previous</Button>
              <Button variant="secondary" className="min-h-11" disabled={current >= items.length - 1} onClick={() => setCurrent(current + 1)}>Next ›</Button>
            </div>
            <div className="mt-5 border-t border-disabled pt-5">
              <SendButtons key={item.studentId} link={item.link} text={item.text} saving={saving} onLog={logWeekly} />
            </div>
          </Card>
          <StatusList items={items} activeIndex={current} onOpen={setCurrent} />
        </div>
      )}
    </>
  );

  const reportsView = (
    <>
      <div className="mb-5">
        <MonthPicker value={month} max={thisMonth} onChange={(m) => go({ month: m })} />
      </div>
      <ErrorBanner error={reportsError} />
      {!reports && !reportsError && <Spinner />}
      {reports && (
        <div className="space-y-5">
          <Counters counts={reports.counts} />
          <Card title="Students" subtitle={`${reports.students.length} students`} flush>
            <Table
              columns={[
                ...REPORT_COLUMNS,
                { key: 'open', label: '', render: (s) => <Link href={`/students/${s.studentId}/report-card?month=${month}`} className={LINK}>Open</Link> },
              ]}
              rows={reports.students.map((s) => ({ ...s, id: s.studentId }))}
              empty="No students on this batch for this month."
            />
          </Card>
        </div>
      )}
    </>
  );

  return (
    <div>
      <PageHeader title="Parent updates" subtitle="Send each parent the week's update or the month's report card on WhatsApp." />
      <Alert tone="info" className="mb-5">
        {tab === 'weekly'
          ? 'WhatsApp opens with the message ready. Press send in WhatsApp, then come back and press Mark as sent.'
          : 'WhatsApp links cannot attach files: download the PDF first, open WhatsApp, attach the PDF, send it, then press Mark as sent.'}
      </Alert>
      <ErrorBanner error={batchError} />
      {!batches && !batchError && <Spinner />}
      {batches && batches.length === 0 && <EmptyState icon="book" title="No batches yet." />}
      {batches && batches.length > 0 && (
        <>
          <div className="mb-5 flex flex-wrap items-end gap-4">
            <Field label="Batch" className="w-full sm:w-80">
              <Select value={batchId} onChange={(e) => go({ batchId: e.target.value })}>
                {batches.map((b) => <option key={b._id} value={b._id}>{`${batchLabel(b)} · ${b.centre?.name || ''}`}</option>)}
              </Select>
            </Field>
            <Tabs label="Parent updates" items={TABS} value={tab} onChange={(id) => go({ tab: id })} />
          </div>
          {tab === 'weekly' ? weeklyView : reportsView}
        </>
      )}
    </div>
  );
}

export default function CoachingPage() {
  return <Shell><ParentUpdatesPage /></Shell>;
}
