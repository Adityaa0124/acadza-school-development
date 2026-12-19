import { useEffect, useState } from 'react';
import { api } from '../../../coaching/services/endpoints';
import { Alert, Button, ErrorBanner, Field, Input, Modal, Select } from '@components/Coaching/ui';
import { formatINR } from '../../../coaching/utils/format';

export function ChangeBatchModal({ studentId, enrolment, role, onClose, onDone }) {
  const isOwner = role === 'superadmin';
  const academicYear = enrolment.fee.academicYear;
  const currentBatchId = enrolment.batch._id;
  const [centres, setCentres] = useState([]);
  const [centreId, setCentreId] = useState(enrolment.centre._id);
  const [batches, setBatches] = useState([]);
  const [batchId, setBatchId] = useState('');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!isOwner) return undefined;
    let active = true;
    api.listCentres()
      .then((res) => { if (active) setCentres(res.centres); })
      .catch((err) => { if (active) setError(err); });
    return () => { active = false; };
  }, [isOwner]);

  useEffect(() => {
    let active = true;
    setBatchId('');
    api.listBatches({ academicYear, isActive: true, centreId })
      .then((res) => { if (active) setBatches(res.batches.filter((b) => b._id !== currentBatchId)); })
      .catch((err) => { if (active) setError(err); });
    return () => { active = false; };
  }, [academicYear, centreId, currentBatchId]);

  const save = async () => {
    if (!batchId) { setError(new Error('Choose a batch.')); return; }
    setSaving(true);
    setError(null);
    try {
      await api.changeBatch(studentId, batchId, reason.trim() || undefined);
      onDone();
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open title="Change batch" onClose={onClose}>
      <div className="space-y-4 text-sm">
        <Alert tone="info">
          The fee, instalments, payments and admission form stay the same. An admission already counted stays in the
          batch where it was counted.
        </Alert>
        <ErrorBanner error={error} />
        {isOwner && (
          <Field label="Centre *">
            <Select value={centreId} onChange={(e) => setCentreId(e.target.value)}>
              {centres.filter((c) => c.isActive).map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
            </Select>
          </Field>
        )}
        <Field label={`Batch in ${academicYear} *`}>
          <Select value={batchId} onChange={(e) => setBatchId(e.target.value)}>
            <option value="">Choose batch</option>
            {batches.map((b) => (
              <option key={b._id} value={b._id}>{`${b.name} — ${formatINR(b.standardFee)}`}</option>
            ))}
          </Select>
        </Field>
        <Field label="Reason (optional)">
          <Input value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
        <div className="flex justify-end gap-2 border-t border-disabled pt-4">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={save} loading={saving} disabled={!batchId}>Change batch</Button>
        </div>
      </div>
    </Modal>
  );
}
