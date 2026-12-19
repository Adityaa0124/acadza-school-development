import { useEffect, useState } from 'react';
import { RequireRole } from '@components/Coaching/RequireRole';
import { Alert, Badge, Button, ButtonLink, Card, EmptyState, ErrorBanner, PageHeader, Spinner, Input } from '@components/Coaching/ui';
import { StatTile } from '@components/Coaching/dashboard/StatTile';
import { api } from '../../../coaching/services/endpoints';
import { currentMonthIST, monthLabel } from '../../../coaching/utils/format';
import { parseTarget, sumTargets } from '../../../coaching/utils/setup';
import Shell from '@components/Coaching/Shell';

function valuesFrom(data) {
  return Object.fromEntries(
    data.centres.flatMap((c) => c.batches.map((b) => [b.batchId, b.target == null ? '' : String(b.target)])),
  );
}

function totalText(label, total) {
  return total === null ? `${label}: No target` : `${label}: ${total}`;
}

function TargetsContent() {
  const [month, setMonth] = useState(currentMonthIST());
  const [data, setData] = useState(null);
  const [values, setValues] = useState({});
  const [saved, setSaved] = useState({});
  const [errors, setErrors] = useState({});
  const [error, setError] = useState(null);
  const [message, setMessage] = useState(null);
  const [saving, setSaving] = useState(false);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let active = true;
    setError(null);
    setMessage(null);
    api.getTargets(month)
      .then((res) => {
        if (!active) return;
        const init = valuesFrom(res);
        setData(res); setValues(init); setSaved(init); setErrors({});
      })
      .catch((err) => { if (active) setError(err); });
    return () => { active = false; };
  }, [month, version]);

  if (!data) return <><ErrorBanner error={error} />{!error && <Spinner />}</>;

  // The inputs belong to data.month; nothing can be edited or saved until the chosen month has loaded.
  const loaded = data.month === month;
  const allBatchIds = data.centres.flatMap((c) => c.batches.map((b) => b.batchId));
  const dirty = allBatchIds.some((id) => (values[id] ?? '') !== (saved[id] ?? ''));
  const allTotal = sumTargets(allBatchIds.map((id) => values[id] ?? ''));

  async function save() {
    const nextErrors = {};
    const targets = allBatchIds.map((batchId) => {
      const { value, error: bad } = parseTarget(values[batchId] ?? '');
      if (bad) nextErrors[batchId] = bad;
      return { batchId, target: value ?? null };
    });
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    setSaving(true); setError(null); setMessage(null);
    try {
      const res = await api.saveTargets(month, targets);
      const init = valuesFrom(res);
      setData(res); setValues(init); setSaved(init);
      setMessage('Targets saved.');
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <PageHeader
        title={`Monthly targets — ${monthLabel(month)}`}
        eyebrow={loaded ? undefined : 'Loading this month…'}
        subtitle="Set per batch. The centre total is the sum."
        actions={(
          <label className="text-sm">
            <span className="mb-1.5 block font-semibold">Month</span>
            <Input
              type="month"
              value={month}
              onChange={(e) => e.target.value && setMonth(e.target.value)}
              disabled={saving}
              className="w-44"
            />
          </label>
        )}
      />
      <ErrorBanner error={error} />
      {message && <Alert tone="ok" role="status" className="mb-4">{message}</Alert>}

      {data.centres.length === 0 ? (
        <EmptyState icon="centres" title="No centres yet. Add a centre and batches first." action={<ButtonLink href="/setup" variant="secondary">Centres and batches</ButtonLink>} />
      ) : (
        <>
          <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {data.centres.map((centre) => {
              const total = sumTargets(centre.batches.map((b) => values[b.batchId] ?? ''));
              return <StatTile key={centre.centreId} icon="centres" label={centre.name} value={total === null ? 'No target' : total} hint="target this month" />;
            })}
            <StatTile icon="targets" label="All centres" value={allTotal === null ? 'No target' : allTotal} hint="target this month" />
          </div>

          <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
            {data.centres.map((centre) => {
              const total = sumTargets(centre.batches.map((b) => values[b.batchId] ?? ''));
              return (
                <Card key={centre.centreId} title={centre.name} icon="centres" flush>
                  {centre.batches.length === 0 ? (
                    <p className="px-6 py-8 text-center text-sm text-muted">No batches in this centre for the current year.</p>
                  ) : (
                    <table className="w-full text-left text-sm">
                      <thead className="bg-hotlightgreen">
                        <tr>
                          <th scope="col" className="border-b border-disabled py-3 pl-6 pr-4 text-xs font-semibold uppercase tracking-wide text-muted">Batch</th>
                          <th scope="col" className="border-b border-disabled px-4 py-3 text-xs font-semibold uppercase tracking-wide text-muted">Course</th>
                          <th scope="col" className="border-b border-disabled px-4 py-3 text-xs font-semibold uppercase tracking-wide text-muted">Year</th>
                          <th scope="col" className="border-b border-disabled py-3 pl-4 pr-6 text-right text-xs font-semibold uppercase tracking-wide text-muted">Target</th>
                        </tr>
                      </thead>
                      <tbody>
                        {centre.batches.map((b) => (
                          <tr key={b.batchId} className="border-b border-disabled last:border-0">
                            <td className="py-2.5 pl-6 pr-4 font-semibold">{b.name}</td>
                            <td className="px-4 py-2.5"><Badge tone="brand">{b.course}</Badge></td>
                            <td className="px-4 py-2.5 text-muted">{b.academicYear}</td>
                            <td className="py-2.5 pl-4 pr-6 text-right">
                              <Input
                                aria-label={`Target for ${b.name}`}
                                inputMode="numeric"
                                value={values[b.batchId] ?? ''}
                                disabled={!loaded}
                                onChange={(e) => setValues((v) => ({ ...v, [b.batchId]: e.target.value }))}
                                className="ml-auto w-24 text-right tabular-nums"
                              />
                              {errors[b.batchId] && <span role="alert" className="mt-1 block text-xs font-medium text-red">{errors[b.batchId]}</span>}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                  <p className="flex justify-between border-t border-disabled bg-hotlightgreen px-6 py-3 text-sm font-semibold">
                    {totalText(`${centre.name} total`, total)}
                  </p>
                </Card>
              );
            })}
          </div>
        </>
      )}

      <div className="sticky bottom-4 z-10 mt-6 rounded-lg border border-disabled bg-white px-6 py-4 shadow-[0_12px_32px_rgba(16,24,40,0.14)]">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-sm font-semibold">{totalText('All centres', allTotal)}</p>
            {dirty && <Badge tone="warn" icon="alert">You have unsaved changes.</Badge>}
          </div>
          <Button onClick={save} loading={saving} disabled={!loaded} icon="check">Save targets</Button>
        </div>
      </div>
    </>
  );
}

function TargetsPage() {
  return (
    <RequireRole roles={['superadmin']}>
      <TargetsContent />
    </RequireRole>
  );
}

export default function CoachingPage() {
  return <Shell><TargetsPage /></Shell>;
}
