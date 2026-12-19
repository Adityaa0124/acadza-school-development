import { useEffect, useState } from 'react';
import { api } from '../../../coaching/services/endpoints';
import { Alert, Button, ErrorBanner, Field, Modal, Select } from '@components/Coaching/ui';
import { DiscountFields } from '@components/Coaching/students/DiscountFields';
import { InstalmentEditor } from '@components/Coaching/students/InstalmentEditor';
import { formatINR, parseRupees, todayIST } from '../../../coaching/utils/format';
import { feeToPlan, yearOpensOn } from '../../../coaching/utils/admission';

// The two academic years after the current enrolment's year.
export function nextYears(academicYear) {
  const start = Number(academicYear.slice(0, 4));
  return [start + 1, start + 2].map((y) => `${y}-${String(y + 1).slice(-2)}`);
}

// restart: the student was never admitted, so the unpaid fee is closed and a new admission fee is made for the next year.
export function NewYearModal({ studentId, studentName, enrolment, role, restart = false, onClose, onDone }) {
  const open = nextYears(enrolment.fee.academicYear).filter((y) => todayIST() >= yearOpensOn(y));
  const years = restart ? open.slice(0, 1) : open;
  const [academicYear, setAcademicYear] = useState(years[0]);
  const [batches, setBatches] = useState([]);
  const [batchId, setBatchId] = useState('');
  const [discount, setDiscount] = useState({ enabled: false, amount: '', reason: '' });
  const [instalments, setInstalments] = useState([{ amount: '', dueDate: '' }]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const batch = batches.find((b) => b._id === batchId);
  const discountAmount = discount.enabled ? parseRupees(discount.amount) || 0 : 0;
  const total = batch ? feeToPlan(batch.standardFee, discountAmount, role) : 0;

  useEffect(() => {
    let active = true;
    setBatchId('');
    api.listBatches({ academicYear, isActive: true, centreId: enrolment.centre._id })
      .then((res) => { if (active) setBatches(res.batches); })
      .catch((err) => { if (active) setError(err); });
    return () => { active = false; };
  }, [academicYear, enrolment.centre._id]);

  const save = async () => {
    if (!batch) { setError(new Error('Choose a batch.')); return; }
    const body = {
      batchId,
      instalments: instalments.map((row) => ({ amount: parseRupees(row.amount), dueDate: row.dueDate })),
    };
    if (discount.enabled) body.discount = { amount: parseRupees(discount.amount), reason: discount.reason.trim() };
    setSaving(true);
    setError(null);
    try {
      if (restart) await api.restartAdmission(studentId, body);
      else await api.createEnrolment(studentId, body);
      onDone();
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open title={restart ? 'Restart admission' : 'Next academic year'} onClose={onClose} size="lg">
      <div className="space-y-4 text-sm">
        {restart ? (
          <Alert tone="info">
            {studentName} is not admitted yet. The unpaid {enrolment.fee.academicYear} fee is closed and kept in history.
            A new admission fee is made for {years[0]} with the same registration number. It is counted once the first
            instalment is paid.
          </Alert>
        ) : (
          <Alert tone="info">
            {studentName} continues with the same registration number. This is not a new admission: it is not counted
            against targets and no new admission form is made. The previous year&apos;s fee record and admission form do
            not change.
          </Alert>
        )}
        <ErrorBanner error={error} />
        <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Academic year *">
          <Select value={academicYear} onChange={(e) => setAcademicYear(e.target.value)}>
            {years.map((y) => <option key={y} value={y}>{y}</option>)}
          </Select>
        </Field>
        <Field label="Batch *">
          <Select value={batchId} onChange={(e) => setBatchId(e.target.value)}>
            <option value="">Choose batch</option>
            {batches.map((b) => (
              <option key={b._id} value={b._id}>{`${b.name} — ${formatINR(b.standardFee)}`}</option>
            ))}
          </Select>
        </Field>
        </div>
        {batch && <p className="rounded-md bg-hotlightgreen px-3 py-2">Course fee <span className="font-semibold tabular-nums">{formatINR(batch.standardFee)}</span></p>}
        <DiscountFields value={discount} onChange={setDiscount} role={role} />
        <InstalmentEditor value={instalments} onChange={setInstalments} total={total} />
        <div className="flex justify-end gap-2 border-t border-disabled pt-4">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={save} loading={saving} disabled={!batch}>Save</Button>
        </div>
      </div>
    </Modal>
  );
}
