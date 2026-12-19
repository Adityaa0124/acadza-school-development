import { Suspense, useEffect, useState } from 'react';
import { useParams, useRouter, useSearchParams } from '../../../../../coaching/navigation';
import { api } from '../../../../../coaching/services/endpoints';
import { Alert, BackLink, Button, EmptyState, ErrorBanner, Modal, Spinner } from '@components/Coaching/ui';
import { MarksForm } from '@components/Coaching/teaching/MarksForm';
import { parseMarks } from '../../../../../coaching/utils/teaching';
import Shell from '@components/Coaching/Shell';

function TestPageWrapper() {
  return (
    <Suspense fallback={<Spinner />}>
      <TestPage />
    </Suspense>
  );
}

function TestPage() {
  const { testId } = useParams();
  const searchParams = useSearchParams();
  const justSaved = searchParams.get('saved') === '1';
  const router = useRouter();
  const [test, setTest] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    api.getTest(testId)
      .then((res) => { if (active) setTest(res.test); })
      .catch((e) => { if (active) setError(e); });
    return () => { active = false; };
  }, [testId]);

  if (error?.status === 404) {
    return (
      <EmptyState
        icon="lock"
        title="This test is not available to you."
        action={<Button variant="secondary" onClick={() => router.push('/teaching')}>Back to classes</Button>}
      />
    );
  }
  if (error) return <ErrorBanner error={error} />;
  if (!test) return <Spinner />;

  return <TestEditor testId={testId} initial={test} justSaved={justSaved} />;
}

// Form values and mark rows from a test as the server returns it.
function fromTest(t) {
  return {
    form: { name: t.name, subject: t.subject, date: t.date, maxMarks: String(t.maxMarks), remark: t.remark || '' },
    rows: t.rows.map((r) => ({
      studentId: r.studentId,
      name: r.name,
      leftBatch: r.leftBatch,
      percent: r.percent,
      text: r.marks === null ? '' : String(r.marks),
    })),
  };
}

function TestEditor({ testId, initial, justSaved }) {
  const router = useRouter();
  const [test, setTest] = useState(initial);
  const [{ form, rows }, setState] = useState(() => fromTest(initial));
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const [saved, setSaved] = useState(justSaved);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState(null);

  const max = Number(form.maxMarks);
  const base = `/teaching/batches/${test.batch._id}/tests`;
  const detailMessages = (saveError?.details || []).map((d) => (typeof d === 'string' ? d : d.message)).filter(Boolean);
  const average = test.stats?.average;

  const changeForm = (patch) => {
    if (patch.date === '') return; // the date input is empty while typing; keep the last date
    setState((s) => ({ ...s, form: { ...s.form, ...patch } }));
  };

  const changeMark = (studentId, text) => {
    setState((s) => ({
      ...s,
      rows: s.rows.map((r) => (r.studentId === studentId ? { ...r, text, percent: null } : r)),
    }));
  };

  const save = async () => {
    setSaving(true);
    setSaveError(null);
    setSaved(false);
    try {
      const res = await api.updateTest(testId, {
        name: form.name.trim(),
        subject: form.subject.trim(),
        date: form.date,
        maxMarks: max,
        remark: form.remark.trim(),
        marks: rows.map((r) => ({ studentId: r.studentId, marks: parseMarks(r.text, max).value })),
      });
      setTest(res.test);
      setState(fromTest(res.test));
      setSaved(true);
    } catch (e) {
      setSaveError(e);
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    setDeleting(true);
    setDeleteError(null);
    try {
      await api.deleteTest(testId);
      router.push(base);
    } catch (e) {
      setDeleteError(e);
      setDeleting(false);
    }
  };

  return (
    <div>
      <BackLink href={base} label="Tests and marks" />
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-[28px] font-bold leading-tight tracking-tight text-black">{test.name}</h1>
          <p className="mt-1.5 text-sm text-muted tabular-nums">
            {`${test.batch.name} · Class average ${average === null || average === undefined ? '-' : `${average}%`}`}
          </p>
        </div>
        {test.canEdit && (
          <Button variant="danger" className="min-h-11" onClick={() => setConfirmDelete(true)}>Delete test</Button>
        )}
      </div>

      {!test.canEdit && (
        <Alert tone="info" className="mb-4">
          You can change tests only for the last 7 days. Ask the owner to change older tests.
        </Alert>
      )}
      {saved && <Alert tone="ok" title="Marks saved" className="mb-4" />}
      <ErrorBanner error={saveError && !detailMessages.length ? saveError : null} />
      {detailMessages.length > 0 && (
        <Alert tone="bad" role="alert" title={saveError.message} className="mb-4">
          <ul className="list-disc pl-5">{detailMessages.map((m) => <li key={m}>{m}</li>)}</ul>
        </Alert>
      )}

      <MarksForm
        form={form}
        onFormChange={changeForm}
        rows={rows}
        onMarkChange={changeMark}
        canEdit={test.canEdit}
        saving={saving}
        onSave={save}
      />

      <Modal open={confirmDelete} title="Delete test" onClose={() => setConfirmDelete(false)}>
        <p className="text-sm text-black">{`Delete ${test.name} and all its marks?`}</p>
        <ErrorBanner error={deleteError} />
        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <Button variant="secondary" onClick={() => setConfirmDelete(false)} disabled={deleting}>Cancel</Button>
          <Button variant="danger" onClick={remove} loading={deleting}>Delete test</Button>
        </div>
      </Modal>
    </div>
  );
}

export default function CoachingPage() {
  return <Shell><TestPageWrapper /></Shell>;
}
