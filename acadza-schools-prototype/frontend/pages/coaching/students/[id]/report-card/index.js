import { newRequestId } from '../../../../../coaching/utils/requestId';
import { Suspense, useEffect, useState } from 'react';
import { useParams, useRouter, useSearchParams } from '../../../../../coaching/navigation';
import { api } from '../../../../../coaching/services/endpoints';
import { Alert, BackLink, Button, ButtonLink, Card, EmptyState, ErrorBanner, PageHeader, Spinner } from '@components/Coaching/ui';
import { RequireRole } from '@components/Coaching/RequireRole';
import { MonthPicker } from '@components/Coaching/teaching/MonthPicker';
import { ReportCardPreview } from '@components/Coaching/parents/ReportCardPreview';
import { SendButtons } from '@components/Coaching/parents/SendButtons';
import { LogStatus } from '@components/Coaching/parents/MessagePreview';
import { currentMonthIST, monthLabel } from '../../../../../coaching/utils/format';
import { previousMonth } from '../../../../../coaching/utils/teaching';
import Shell from '@components/Coaching/Shell';

const MONTH_RE = /^\d{4}-\d{2}$/;

function ReportCardPage() {
  return (
    <RequireRole roles={['superadmin', 'staff']}>
      <Suspense fallback={<Spinner />}>
        <ReportCard />
      </Suspense>
    </RequireRole>
  );
}

function ReportCard() {
  const { id } = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const thisMonth = currentMonthIST();
  const monthParam = searchParams.get('month');
  const month = MONTH_RE.test(monthParam || '') && monthParam <= thisMonth ? monthParam : previousMonth(thisMonth);

  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [downloading, setDownloading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    setData(null);
    setError(null);
    setActionError(null);
    api.getReportCard(id, month)
      .then((res) => { if (active) setData(res); })
      .catch((e) => { if (active) setError(e); });
    return () => { active = false; };
  }, [id, month]);

  if (error?.status === 404) {
    return (
      <EmptyState
        icon="lock"
        title="This student is not available to you."
        action={<ButtonLink href="/students" variant="secondary">Back to students</ButtonLink>}
      />
    );
  }
  if (error) return <ErrorBanner error={error} />;
  if (!data) return <Spinner />;

  const { reportCard: r, message, lastLog } = data;

  async function download() {
    setDownloading(true);
    setActionError(null);
    try {
      await api.downloadReportCard(id, month);
    } catch (e) {
      setActionError(e);
    } finally {
      setDownloading(false);
    }
  }

  async function logSent(status, note) {
    setSaving(true);
    setActionError(null);
    try {
      const res = await api.logMessage({
        kind: 'report_card',
        studentId: id,
        batchId: r.batch._id,
        period: month,
        status,
        note: note || undefined,
        requestId: newRequestId(),
      });
      setData({ ...data, lastLog: res.log });
    } catch (e) {
      setActionError(e);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <BackLink href={`/students/${id}`} label="Student profile" />
      <PageHeader title="Monthly report card" subtitle={`${r.student.name} · ${monthLabel(month)}`} />
      <div className="mb-6">
        <MonthPicker value={month} max={thisMonth} onChange={(m) => router.replace(`/students/${id}/report-card?month=${m}`)} />
      </div>

      <ReportCardPreview reportCard={r} />

      <Card title="Send to parent" className="mt-6">
        <Alert tone="info" className="mb-5">
          WhatsApp links cannot attach files: download the PDF first, open WhatsApp, attach the PDF, send it, then press Mark as sent.
        </Alert>
        <ErrorBanner error={actionError} />
        <ol className="space-y-6">
          <li className="space-y-3">
            <p className="font-semibold text-black">1. Download the PDF</p>
            <Button variant="secondary" className="min-h-11" icon="download" loading={downloading} onClick={download}>
              Download PDF
            </Button>
          </li>
          <li className="space-y-3">
            <p className="font-semibold text-black">2. Open WhatsApp, attach the PDF, send it, then mark the result</p>
            <SendButtons key={month} link={message.link} text={message.text} saving={saving} onLog={logSent} />
          </li>
        </ol>
        <p className="mt-6 flex flex-wrap items-center gap-2 text-sm text-muted">
          Last update: <LogStatus log={lastLog} />
        </p>
      </Card>
    </div>
  );
}

export default function CoachingPage() {
  return <Shell><ReportCardPage /></Shell>;
}
