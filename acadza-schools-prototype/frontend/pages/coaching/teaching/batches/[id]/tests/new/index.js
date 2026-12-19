import { newRequestId } from '../../../../../../../coaching/utils/requestId';
import { useEffect, useState } from 'react';
import { useParams, useRouter } from '../../../../../../../coaching/navigation';
import { api } from '../../../../../../../coaching/services/endpoints';
import { Alert, BackLink, Button, EmptyState, ErrorBanner, Spinner } from '@components/Coaching/ui';
import { MarksForm } from '@components/Coaching/teaching/MarksForm';
import { parseMarks } from '../../../../../../../coaching/utils/teaching';
import { todayIST } from '../../../../../../../coaching/utils/format';
import Shell from '@components/Coaching/Shell';

function NewTestPage() {
  const { id: batchId } = useParams();
  const router = useRouter();
  // One id per opened form: a double tap sends the same id, so the server saves one test.
  const [requestId] = useState(() => newRequestId());
  const [form, setForm] = useState({ name: '', subject: '', date: todayIST(), maxMarks: '100', remark: '' });
  const [batch, setBatch] = useState(null);
  const [rows, setRows] = useState([]);
  const [rosterDate, setRosterDate] = useState(null); // date of the student list on screen
  const [loadError, setLoadError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(null);

  // The roster depends on the test date. Typed marks are kept for students still on the list.
  useEffect(() => {
    let active = true;
    api.teachingBatch(batchId, form.date)
      .then((res) => {
        if (!active) return;
        setBatch(res.batch);
        setRosterDate(form.date);
        setRows((prev) => res.students.map((s) => ({
          studentId: s._id,
          name: s.name,
          leftBatch: false,
          percent: null,
          text: prev.find((p) => p.studentId === s._id)?.text ?? '',
        })));
      })
      .catch((e) => { if (active) setLoadError(e); });
    return () => { active = false; };
  }, [batchId, form.date]);

  if (loadError?.status === 404) {
    return <EmptyState icon="lock" title="This batch is not available to you." />;
  }
  if (loadError) return <ErrorBanner error={loadError} />;
  if (!batch) return <Spinner />;

  const max = Number(form.maxMarks);
  const detailMessages = (saveError?.details || []).map((d) => (typeof d === 'string' ? d : d.message)).filter(Boolean);

  const changeForm = (patch) => {
    if (patch.date === '') return; // the date input is empty while typing; keep the last date
    setForm((f) => ({ ...f, ...patch }));
  };

  const changeMark = (studentId, text) => {
    setRows((rs) => rs.map((r) => (r.studentId === studentId ? { ...r, text } : r)));
  };

  const save = async () => {
    setSaving(true);
    setSaveError(null);
    try {
      const res = await api.createTest({
        requestId,
        batchId,
        name: form.name.trim(),
        subject: form.subject.trim(),
        date: form.date,
        maxMarks: max,
        remark: form.remark.trim(),
        marks: rows.map((r) => ({ studentId: r.studentId, marks: parseMarks(r.text, max).value })),
      });
      router.push(`/teaching/tests/${res.test._id}?saved=1`);
    } catch (e) {
      if (e.code === 'ALREADY_SAVED') {
        router.push(`/teaching/batches/${batchId}/tests`);
        return;
      }
      setSaveError(e);
      setSaving(false);
    }
  };

  return (
    <div>
      <BackLink href={`/teaching/batches/${batchId}/tests`} label="Tests and marks" />
      <div className="mb-6">
        <h1 className="text-[28px] font-bold leading-tight tracking-tight text-black">Add test</h1>
        <p className="mt-1.5 text-sm text-muted">{batch.name}</p>
      </div>

      <ErrorBanner error={saveError && !detailMessages.length ? saveError : null} />
      {detailMessages.length > 0 && (
        <Alert tone="bad" role="alert" title={saveError.message} className="mb-4">
          <ul className="list-disc pl-5">{detailMessages.map((m) => <li key={m}>{m}</li>)}</ul>
        </Alert>
      )}

      {rosterDate !== form.date && <p className="mb-4 text-sm text-muted">Loading the student list for this date…</p>}
      {rosterDate === form.date && rows.length === 0 && (
        <p className="mb-4 text-sm text-muted">No admitted students on this date yet. Change the date to see the list.</p>
      )}
      <MarksForm
        form={form}
        onFormChange={changeForm}
        rows={rows}
        onMarkChange={changeMark}
        canEdit
        saving={saving}
        onSave={save}
        ready={rosterDate === form.date}
      />
    </div>
  );
}

export default function CoachingPage() {
  return <Shell><NewTestPage /></Shell>;
}
