import { useEffect, useState } from 'react';
import { useParams, useRouter } from '../../../../../../coaching/navigation';
import { api } from '../../../../../../coaching/services/endpoints';
import { Alert, BackLink, Button, Card, EmptyState, ErrorBanner, Field, Spinner } from '@components/Coaching/ui';
import BatchNav from '@components/Coaching/teaching/BatchNav';
import { WeekPicker } from '@components/Coaching/teaching/WeekPicker';
import { weekLabel } from '../../../../../../coaching/utils/teaching';
import { formatDate } from '../../../../../../coaching/utils/format';
import Shell from '@components/Coaching/Shell';

const TOPICS_MAX = 1000;
const REMARKS_MAX = 500;

function SyllabusPage() {
  const { id: batchId } = useParams();
  const router = useRouter();
  const [data, setData] = useState(null);
  const [week, setWeek] = useState(null);
  const [error, setError] = useState(null);
  // The selected week is fetched on its own, so a week older than the list above never shows as empty by mistake.
  const [weekData, setWeekData] = useState(null); // { week, entry }
  const [weekVersion, setWeekVersion] = useState(0);

  const load = () => api.listSyllabus(batchId)
    .then((res) => { setData(res); setWeek((w) => w || res.thisWeek); })
    .catch(setError);

  useEffect(() => { load(); }, [batchId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!week) return undefined;
    let active = true;
    api.listSyllabus(batchId, week, week)
      .then((res) => { if (active) setWeekData({ week, entry: res.entries[0] || null }); })
      .catch((e) => { if (active) setError(e); });
    return () => { active = false; };
  }, [batchId, week, weekVersion]);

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
  if (!data || !week) return <Spinner />;

  const { batch, thisWeek, entries } = data;
  const base = `/teaching/batches/${batchId}`;
  const weekLoaded = weekData?.week === week;
  const entry = weekLoaded ? weekData.entry : null;
  const editable = entry ? entry.canEdit : true;
  const earlier = entries.filter((e) => e.weekStart < thisWeek);

  return (
    <div>
      <BackLink href={base} label={batch.name} />
      <BatchNav batchId={batchId} />
      <div className="mb-6">
        <h1 className="text-[28px] font-bold leading-tight tracking-tight text-black">Syllabus covered</h1>
        <p className="mt-1.5 text-sm text-muted">{`${batch.name} · Week of ${weekLabel(week)}`}</p>
      </div>

      <div className="mb-5">
        <WeekPicker value={week} max={thisWeek} onChange={setWeek} />
      </div>

      {weekLoaded && !editable && (
        <Alert tone="info" className="mb-4">
          You can change only this week and last week. Ask the owner for older weeks.
        </Alert>
      )}

      {/* Keyed by week so the form starts from that week's saved text. */}
      {weekLoaded
        ? <SyllabusForm key={week} entry={entry} editable={editable} batchId={batchId} weekStart={week} onSaved={() => { setWeekVersion((v) => v + 1); return load(); }} />
        : <Spinner />}

      {earlier.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 text-lg font-semibold text-black">Earlier weeks</h2>
          <ul className="space-y-3">
            {earlier.map((e) => (
              <li key={e.weekStart}>
                <Card>
                  <p className="font-semibold text-black">{`Week of ${weekLabel(e.weekStart)}`}</p>
                  <p className="mt-2 whitespace-pre-line text-sm text-black">{e.topics}</p>
                  {e.remarks && <p className="mt-2 whitespace-pre-line text-sm text-muted">{e.remarks}</p>}
                  <p className="mt-3 text-xs text-muted">{`by ${e.updatedBy?.name || 'staff'} · ${formatDate(e.updatedAt)}`}</p>
                </Card>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function SyllabusForm({ entry, editable, batchId, weekStart, onSaved }) {
  const [topics, setTopics] = useState(entry?.topics || '');
  const [remarks, setRemarks] = useState(entry?.remarks || '');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const [saved, setSaved] = useState(false);

  const canSave = editable && !saving && topics.trim().length > 0;

  const save = async () => {
    setSaving(true);
    setSaveError(null);
    setSaved(false);
    try {
      await api.saveSyllabus({ batchId, weekStart, topics: topics.trim(), remarks: remarks.trim() });
      setSaved(true);
      await onSaved();
    } catch (e) {
      setSaveError(e);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className="pb-24 sm:pb-6">
      <ErrorBanner error={saveError} />
      {saved && <Alert tone="ok" title="Syllabus saved" className="mb-4" />}
      <div className="space-y-5">
        <Field label="Topics covered">
          <textarea
            rows={4}
            required
            maxLength={TOPICS_MAX}
            value={topics}
            disabled={!editable || saving}
            onChange={(e) => setTopics(e.target.value)}
            className="mt-0 w-full rounded-md border border-disabled bg-white px-3 py-2 text-sm text-black focus:border-primary focus:outline-none focus:ring focus:ring-primary/15 disabled:bg-hotlightgreen disabled:text-muted"
          />
          <span className="mt-1 block text-right text-xs text-muted tabular-nums">{`${topics.length} / ${TOPICS_MAX}`}</span>
        </Field>
        <Field label="Remarks for parents (optional)" hint="Shown in the weekly WhatsApp message">
          <textarea
            rows={3}
            maxLength={REMARKS_MAX}
            value={remarks}
            disabled={!editable || saving}
            onChange={(e) => setRemarks(e.target.value)}
            className="mt-0 w-full rounded-md border border-disabled bg-white px-3 py-2 text-sm text-black focus:border-primary focus:outline-none focus:ring focus:ring-primary/15 disabled:bg-hotlightgreen disabled:text-muted"
          />
        </Field>
      </div>
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-disabled bg-white px-4 py-3 shadow-[0_1px_2px_rgba(16,24,40,0.04)] sm:sticky sm:bottom-0 sm:z-0 sm:mt-6 sm:rounded-b-lg sm:border-0 sm:px-0 sm:py-0 sm:shadow-none">
        <Button className="min-h-11 w-full sm:w-auto" onClick={save} disabled={!canSave} loading={saving}>Save syllabus</Button>
      </div>
    </Card>
  );
}

export default function CoachingPage() {
  return <Shell><SyllabusPage /></Shell>;
}
