import { Suspense, useEffect, useState } from 'react';
import { useParams, useRouter, useSearchParams } from '../../../../../../coaching/navigation';
import { api } from '../../../../../../coaching/services/endpoints';
import { Alert, BackLink, Button, Card, EmptyState, ErrorBanner, Spinner } from '@components/Coaching/ui';
import BatchNav from '@components/Coaching/teaching/BatchNav';
import { MonthPicker } from '@components/Coaching/teaching/MonthPicker';
import { currentMonthIST, monthLabel } from '../../../../../../coaching/utils/format';
import Shell from '@components/Coaching/Shell';

const MONTH_RE = /^\d{4}-\d{2}$/;

function RemarksPage() {
  return (
    <Suspense fallback={<Spinner />}>
      <Remarks />
    </Suspense>
  );
}

function Remarks() {
  const { id: batchId } = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const currentMonth = currentMonthIST();
  const requested = searchParams.get('month');
  const month = requested && MONTH_RE.test(requested) && requested <= currentMonth ? requested : currentMonth;
  const base = `/teaching/batches/${batchId}`;

  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  // Only the rows the user typed in; everything else shows the saved text.
  const [texts, setTexts] = useState({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let active = true;
    setData(null);
    setError(null);
    setTexts({});
    setSaved(false);
    setSaveError(null);
    api.getRemarks(batchId, month)
      .then((res) => { if (active) setData(res); })
      .catch((e) => { if (active) setError(e); });
    return () => { active = false; };
  }, [batchId, month]);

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

  const { batch, canEdit, rows } = data;
  const shown = (row) => (texts[row.studentId] !== undefined ? texts[row.studentId] : row.text);
  const changed = rows.filter((r) => texts[r.studentId] !== undefined && texts[r.studentId].trim() !== r.text);

  const setMonth = (next) => router.replace(`${base}/remarks?month=${next}`, { scroll: false });

  const save = async () => {
    setSaving(true);
    setSaveError(null);
    setSaved(false);
    try {
      const res = await api.saveRemarks({
        batchId,
        month,
        remarks: changed.map((r) => ({ studentId: r.studentId, text: texts[r.studentId].trim() })),
      });
      setData(res);
      setTexts({});
      setSaved(true);
    } catch (e) {
      setSaveError(e);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <BackLink href={base} label={batch.name} />
      <BatchNav batchId={batchId} />
      <div className="mb-6">
        <h1 className="text-[28px] font-bold leading-tight tracking-tight text-black">Monthly remarks</h1>
        <p className="mt-1.5 text-sm text-muted">{`${batch.name} · ${monthLabel(month)} · shown on the report card`}</p>
      </div>

      <div className="mb-5">
        <MonthPicker value={month} max={currentMonth} onChange={setMonth} />
      </div>

      {!canEdit && (
        <Alert tone="info" className="mb-4">
          You can write remarks for this month and last month.
        </Alert>
      )}
      {saved && <Alert tone="ok" title="Remarks saved" className="mb-4" />}
      <ErrorBanner error={saveError} />

      <p className="mb-3 text-sm text-muted">Leave empty for no remark.</p>
      <Card flush className="pb-24 sm:pb-0">
        {rows.length === 0 ? (
          <p className="px-6 py-10 text-center text-sm text-muted">No admitted students in this batch yet.</p>
        ) : (
          <ul>
            {rows.map((row) => (
              <li key={row.studentId} className="border-b border-disabled px-4 py-3 last:border-0 sm:px-6">
                <p className="font-semibold text-black">{row.name}</p>
                <textarea
                  rows={2}
                  maxLength={500}
                  aria-label={`Remark for ${row.name}`}
                  value={shown(row)}
                  disabled={!canEdit || saving}
                  onChange={(e) => setTexts((t) => ({ ...t, [row.studentId]: e.target.value }))}
                  className="mt-2 w-full rounded-md border border-disabled bg-white px-3 py-2 text-sm text-black focus:border-primary focus:outline-none focus:ring focus:ring-primary/15 disabled:bg-hotlightgreen disabled:text-muted"
                />
                {row.updatedBy && shown(row) === row.text && (
                  <p className="mt-1 text-xs text-muted">{`by ${row.updatedBy.name}`}</p>
                )}
              </li>
            ))}
          </ul>
        )}
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-disabled bg-white px-4 py-3 shadow-[0_1px_2px_rgba(16,24,40,0.04)] sm:sticky sm:bottom-0 sm:z-0 sm:rounded-b-lg">
          <Button
            className="min-h-11 w-full sm:w-auto"
            onClick={save}
            disabled={!canEdit || saving || changed.length === 0}
            loading={saving}
          >
            Save remarks
          </Button>
        </div>
      </Card>
    </div>
  );
}

export default function CoachingPage() {
  return <Shell><RemarksPage /></Shell>;
}
