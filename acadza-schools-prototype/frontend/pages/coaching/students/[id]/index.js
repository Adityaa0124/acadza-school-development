import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from '../../../../coaching/navigation';
import { useSelector } from '../../../../coaching/store/hooks';
import { api } from '../../../../coaching/services/endpoints';
import { AuthImage } from '@components/Coaching/AuthImage';
import { Alert, Button, ButtonLink, Card, BackLink, DetailList, EmptyState, ErrorBanner, Modal, Spinner, StatusBadge, Tabs } from '@components/Coaching/ui';
import { Icon } from '@components/Coaching/Icon';
import { StudentDetailsForm } from '@components/Coaching/students/StudentDetailsForm';
import { AttendanceCard } from '@components/Coaching/profile/AttendanceCard';
import { FeeCard } from '@components/Coaching/profile/FeeCard';
import { PaymentsTable } from '@components/Coaching/profile/PaymentsTable';
import { HistoryList } from '@components/Coaching/profile/HistoryList';
import { NewYearModal, nextYears } from '@components/Coaching/profile/NewYearModal';
import { ChangeBatchModal } from '@components/Coaching/profile/ChangeBatchModal';
import { formatDate, todayIST } from '../../../../coaching/utils/format';
import { normalisePhone, validateStudentStep, yearOpensOn } from '../../../../coaching/utils/admission';
import Shell from '@components/Coaching/Shell';

const PHOTO_MAX_BYTES = 2 * 1024 * 1024;
const EDITABLE_FIELDS = ['name', 'dob', 'grade', 'school', 'phone', 'email', 'parentName', 'parentRelation', 'parentPhone', 'parentWhatsapp'];

function detailsForm(student) {
  return {
    name: student.name || '',
    dob: student.dob || '',
    grade: student.grade || '',
    school: student.school || '',
    phone: student.phone || '',
    email: student.email || '',
    parentName: student.parentName || '',
    parentRelation: student.parentRelation || '',
    parentPhone: student.parentPhone || '',
    sameWhatsapp: student.parentWhatsapp === student.parentPhone,
    parentWhatsapp: student.parentWhatsapp || '',
  };
}

// Only the fields that changed are sent.
function detailsPatch(student, form) {
  const next = {
    name: form.name.trim(),
    dob: form.dob,
    grade: form.grade.trim(),
    school: form.school.trim(),
    phone: normalisePhone(form.phone),
    email: form.email.trim(),
    parentName: form.parentName.trim(),
    parentRelation: form.parentRelation,
    parentPhone: normalisePhone(form.parentPhone),
    parentWhatsapp: normalisePhone(form.sameWhatsapp ? form.parentPhone : form.parentWhatsapp),
  };
  const patch = {};
  for (const key of EDITABLE_FIELDS) {
    if ((student[key] || '') !== next[key]) patch[key] = next[key];
  }
  return patch;
}

function StudentProfilePage() {
  const { id } = useParams();
  const role = useSelector((s) => s.auth.user.role);
  const [data, setData] = useState(null);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState(null);
  const [version, setVersion] = useState(0);
  const [selectedFeeId, setSelectedFeeId] = useState(null);
  const [payments, setPayments] = useState(null);
  const [modal, setModal] = useState(null);
  const [detailsValue, setDetailsValue] = useState(null);
  const [detailsErrors, setDetailsErrors] = useState({});
  const [detailsError, setDetailsError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [photoKey, setPhotoKey] = useState(0);
  const [notice, setNotice] = useState(null);
  const selectNewest = useRef(false);

  const changed = useCallback(() => setVersion((v) => v + 1), []);
  const loadPhoto = useCallback(() => api.studentPhoto(id), [id]);

  useEffect(() => {
    let active = true;
    api.getStudent(id)
      .then((res) => {
        if (!active) return;
        setData(res);
        // After "Next academic year" the new enrolment is the newest one, so select it.
        const wantNewest = selectNewest.current;
        selectNewest.current = false;
        setSelectedFeeId((prev) => {
          if (wantNewest) return res.enrolments[0]?.fee._id ?? null;
          return res.enrolments.some((e) => e.fee._id === prev) ? prev : res.currentFeeId;
        });
      })
      .catch((err) => {
        if (!active) return;
        if (err.code === 'NOT_FOUND') setNotFound(true);
        else setError(err);
      });
    return () => { active = false; };
  }, [id, version]);

  useEffect(() => {
    if (!selectedFeeId) return undefined;
    let active = true;
    setPayments(null);
    api.listPayments(selectedFeeId)
      .then((res) => { if (active) setPayments(res.payments); })
      .catch((err) => { if (active) setError(err); });
    return () => { active = false; };
  }, [selectedFeeId, version]);

  if (notFound) {
    return <EmptyState icon="students" title="Student not found" action={<ButtonLink href="/students" variant="secondary" icon="arrowLeft">Back to students</ButtonLink>} />;
  }
  if (!data) return <>{error ? <ErrorBanner error={error} /> : <Spinner />}</>;

  const { student, enrolments, currentFeeId } = data;
  const current = enrolments.find((e) => e.fee._id === currentFeeId) || enrolments[0];
  const selected = enrolments.find((e) => e.fee._id === selectedFeeId) || enrolments[0];
  const admissionYear = enrolments.find((e) => e.fee.kind === 'admission')?.fee.academicYear;
  const close = () => setModal(null);
  // Buttons match what the server accepts: restart only with no payment, both only once the next year has opened.
  const nextYear = current ? nextYears(current.fee.academicYear)[0] : null;
  const opensOn = nextYear ? yearOpensOn(nextYear) : null;
  const nextYearOpen = !!opensOn && todayIST() >= opensOn;
  const status = current?.summary.status;

  const openDetails = () => {
    setDetailsValue(detailsForm(student));
    setDetailsErrors({});
    setDetailsError(null);
    setModal('details');
  };

  const saveDetails = async () => {
    // Batch and centre are not edited here, so they are filled in only to pass the shared check.
    const errors = validateStudentStep({ ...detailsValue, batchId: 'edit', centreId: 'edit' }, role);
    setDetailsErrors(errors);
    if (Object.keys(errors).length) return;
    const patch = detailsPatch(student, detailsValue);
    if (Object.keys(patch).length === 0) { close(); return; }
    setSaving(true);
    setDetailsError(null);
    try {
      await api.updateStudent(id, patch);
      close();
      changed();
    } catch (err) {
      setDetailsError(err);
    } finally {
      setSaving(false);
    }
  };

  const pickPhoto = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > PHOTO_MAX_BYTES) { setError(new Error('Photo must be 2 MB or smaller.')); return; }
    setError(null);
    try {
      await api.uploadPhoto(id, file);
      setPhotoKey((k) => k + 1);
      changed();
    } catch (err) {
      setError(err);
    }
  };

  const downloadForm = (n) => {
    api.downloadAdmissionForm(n.feeId).catch((err) => setError(err));
  };

  const batchLine = current
    ? `${student.regNo} · ${student.grade} · ${current.batch.name} · ${current.centre.name}`
    : student.regNo;

  return (
    <>
      <BackLink href="/students" label="Students" />
      <ErrorBanner error={error} />

      {notice && (
        <Alert
          tone="ok"
          className="mb-5"
          title="Admitted. The admission form is ready."
          actions={(
            <>
              <Button size="sm" icon="download" onClick={() => downloadForm(notice)}>Download admission form</Button>
              <Button size="sm" variant="secondary" onClick={() => setNotice(null)}>Dismiss</Button>
            </>
          )}
        />
      )}

      <section className="mb-6 rounded-lg border border-disabled bg-white p-6 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
        <div className="flex flex-wrap items-start gap-6">
          <div className="relative">
            <AuthImage key={photoKey} load={loadPhoto} alt={student.name} className="h-[120px] w-[100px] rounded-lg border border-disabled object-cover" />
            <label
              title="Change photo"
              className="absolute -bottom-2 -right-2 flex h-9 w-9 items-center justify-center rounded-full border-2 border-white bg-primary text-white shadow-[0_1px_2px_rgba(16,24,40,0.04)] hover:bg-primary-64 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-primary"
            >
              <Icon name="camera" className="h-4 w-4" />
              <span className="sr-only">Change photo</span>
              <input type="file" accept="image/png,image/jpeg" className="sr-only" onChange={pickPhoto} />
            </label>
          </div>
          <div className="min-w-[240px] flex-1">
            <h1 className="text-[28px] font-bold leading-tight tracking-tight">{student.name}</h1>
            <p className="mt-1 text-sm text-muted">{batchLine}</p>
            {current && <div className="mt-3"><StatusBadge status={current.summary.status} overdue={current.summary.isOverdue} /></div>}
            <p className="mt-3 text-xs text-muted">Admission forms already created keep the old photo.</p>
          </div>
          <div className="flex flex-wrap items-start gap-2">
            <Button variant="secondary" icon="edit" onClick={openDetails}>Edit details</Button>
            <ButtonLink href={`/students/${id}/report-card`} variant="secondary" icon="download">Report card</ButtonLink>
            <Button variant="secondary" onClick={() => setModal('batch')} disabled={!current}>Change batch</Button>
            <Button variant="secondary" onClick={() => setModal('newYear')} disabled={!nextYearOpen}>Next academic year</Button>
            {status === 'awaiting_payment' && (
              <Button variant="secondary" onClick={() => setModal('restart')} disabled={!nextYearOpen}>
                {`Restart admission for ${nextYear}`}
              </Button>
            )}
          </div>
          {current && !nextYearOpen && (
            <p className="w-full text-right text-xs text-muted">{`Next year opens on ${formatDate(opensOn)}.`}</p>
          )}
          {status === 'part_paid_not_admitted' && (
            <p className="w-full text-right text-xs text-muted">Restart needs the owner&apos;s refund or carry-over decision.</p>
          )}
        </div>
      </section>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-6">
          {enrolments.length > 0 && (
            <Tabs
              label="Academic years"
              value={selected?.fee._id}
              onChange={setSelectedFeeId}
              items={enrolments.map((e) => ({
                id: e.fee._id,
                label: `${e.fee.academicYear} · ${e.batch.name} (${e.fee.kind === 'admission' ? 'admission' : 'continuing'})`,
              }))}
            />
          )}

          {selected && (
            <>
              <FeeCard
                key={selected.fee._id}
                enrolment={selected}
                studentName={student.name}
                role={role}
                admissionYear={admissionYear}
                onChanged={changed}
                onAdmitted={setNotice}
              />
              <Card title="Payments" icon="wallet" flush>
                <PaymentsTable payments={payments} />
              </Card>
            </>
          )}
        </div>

        <div className="min-w-0 space-y-6">
          <Card title="Student and parent" icon="user">
            <DetailList
              columns={2}
              items={[
                ['Date of birth', formatDate(student.dob)],
                ['Class', student.grade],
                ['School', student.school],
                ['Student mobile', student.phone],
                ['Email', student.email],
                ['Admitted on', student.admittedAt ? formatDate(student.admittedAt) : 'Not yet admitted'],
                ['Parent / guardian', `${student.parentName} · ${student.parentRelation}`],
                ['Parent mobile', student.parentPhone],
                ['WhatsApp', student.parentWhatsapp],
              ]}
            />
          </Card>
          {current && <AttendanceCard studentId={id} academicYear={current.fee.academicYear} />}
          <Card title="History" icon="history">
            <HistoryList history={student.history || []} />
          </Card>
        </div>
      </div>

      <Modal open={modal === 'details'} title="Edit details" onClose={close} size="lg">
        {detailsValue && (
          <div className="space-y-5">
            <ErrorBanner error={detailsError} />
            <StudentDetailsForm value={detailsValue} onChange={setDetailsValue} errors={detailsErrors} showBatch={false} role={role} />
            <div className="flex justify-end gap-2 border-t border-disabled pt-4">
              <Button variant="secondary" onClick={close}>Cancel</Button>
              <Button onClick={saveDetails} loading={saving}>Save details</Button>
            </div>
          </div>
        )}
      </Modal>

      {modal === 'batch' && current && (
        <ChangeBatchModal studentId={id} enrolment={current} role={role} onClose={close} onDone={() => { changed(); close(); }} />
      )}

      {(modal === 'newYear' || modal === 'restart') && current && (
        <NewYearModal
          studentId={id}
          studentName={student.name}
          enrolment={current}
          role={role}
          restart={modal === 'restart'}
          onClose={close}
          onDone={() => { selectNewest.current = true; changed(); close(); }}
        />
      )}
    </>
  );
}

export default function CoachingPage() {
  return <Shell><StudentProfilePage /></Shell>;
}
