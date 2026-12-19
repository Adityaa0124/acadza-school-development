import { newRequestId } from '../../../../coaching/utils/requestId';
import { Suspense, useEffect, useState } from 'react';
import Link from '@components/Coaching/Link';
import { useRouter, useSearchParams } from '../../../../coaching/navigation';
import { useSelector } from '../../../../coaching/store/hooks';
import { api } from '../../../../coaching/services/endpoints';
import { Alert, Button, Card, ErrorBanner, LINK, PageHeader, Spinner } from '@components/Coaching/ui';
import { Icon } from '@components/Coaching/Icon';
import { StepProgress } from '@components/Coaching/students/StepProgress';
import { StudentDetailsForm } from '@components/Coaching/students/StudentDetailsForm';
import { InstalmentEditor } from '@components/Coaching/students/InstalmentEditor';
import { DiscountFields } from '@components/Coaching/students/DiscountFields';
import { RecordPaymentForm } from '@components/Coaching/students/RecordPaymentForm';
import { currentAcademicYear, errorText, formatINR, parseRupees, STATUS_LABEL, todayIST } from '../../../../coaching/utils/format';
import { submitPayment, unresolvedPayment } from '../../../../coaching/utils/paymentAttempt';
import { buildRegisterBody, feeToPlan, isValidPhone, normalisePhone, validateStudentStep } from '../../../../coaching/utils/admission';
import Shell from '@components/Coaching/Shell';

function NewAdmissionPage() {
  // Changing the key remounts the flow, which resets every field and makes a new requestId.
  const [session, setSession] = useState(0);
  return (
    <Suspense fallback={<Spinner />}>
      <NewAdmission key={session} onNew={() => setSession((s) => s + 1)} />
    </Suspense>
  );
}

function NewAdmission({ onNew }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const role = useSelector((s) => s.auth.user.role);
  const [step, setStep] = useState(1);
  const [form, setForm] = useState(() => ({
    name: '', dob: '', grade: '', school: '', phone: '', email: '',
    parentName: '', parentRelation: '', parentPhone: searchParams.get('phone') || '',
    parentWhatsapp: '', sameWhatsapp: true,
    academicYear: currentAcademicYear(todayIST()), centreId: '', batchId: '', photoFile: null,
  }));
  const [errors, setErrors] = useState({});
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [requestId] = useState(() => newRequestId());
  const [phoneCheck, setPhoneCheck] = useState(null);
  const [discount, setDiscount] = useState({ enabled: false, amount: '', reason: '' });
  const [instalments, setInstalments] = useState([]);
  const [batch, setBatch] = useState(null);
  const [alreadySaved, setAlreadySaved] = useState(false);
  const [student, setStudent] = useState(null);
  const [enrolment, setEnrolment] = useState(null);
  const [warnings, setWarnings] = useState([]);
  const [photoError, setPhotoError] = useState('');
  const [paymentError, setPaymentError] = useState(null);
  const [paymentKey, setPaymentKey] = useState(0);
  const [paymentInfo, setPaymentInfo] = useState('');

  const phone = normalisePhone(form.parentPhone);

  // Advisory only: matches and other-centre counts never block saving.
  useEffect(() => {
    if (!isValidPhone(phone)) {
      setPhoneCheck(null);
      return undefined;
    }
    let active = true;
    api.phoneCheck(phone)
      .then((res) => { if (active) setPhoneCheck(res); })
      .catch(() => { if (active) setPhoneCheck(null); });
    return () => { active = false; };
  }, [phone]);

  const discountAmount = discount.enabled ? (parseRupees(discount.amount) || 0) : 0;
  const planTotal = batch ? feeToPlan(batch.standardFee, discountAmount, role) : 0;

  const continueToFee = async () => {
    const found = validateStudentStep(form, role);
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    setError(null);
    try {
      const res = await api.getBatch(form.batchId);
      setBatch(res.batch);
      setInstalments([{ amount: String(res.batch.standardFee), dueDate: todayIST() }]);
      setStep(2);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  const saveStudent = async () => {
    setBusy(true);
    setError(null);
    try {
      const body = buildRegisterBody(form, discount, instalments, requestId);
      const res = await api.registerStudent(body);
      let photoFailure = '';
      if (form.photoFile) {
        try {
          await api.uploadPhoto(res.student._id, form.photoFile);
        } catch (e) {
          photoFailure = `The photo could not be saved (${errorText(e)}). You can add it from the profile.`;
        }
      }
      setStudent(res.student);
      setEnrolment(res.enrolment);
      setWarnings(res.warnings || []);
      setPhotoError(photoFailure);
      setStep(3);
    } catch (e) {
      if (e.code === 'ALREADY_SAVED') setAlreadySaved(true);
      else setError(e);
    } finally {
      setBusy(false);
    }
  };

  const recordPayment = async (payload) => {
    setBusy(true);
    setPaymentError(null);
    setPaymentInfo('');
    const feeId = enrolment.fee._id;
    try {
      const res = await submitPayment(feeId, payload, (body) => api.recordPayment(feeId, body));
      setEnrolment(res.enrolment);
      setPaymentKey((k) => k + 1);
    } catch (e) {
      // ALREADY_SAVED answers a resend of the same unresolved payment: it is saved. NETWORK: it may be.
      if (e.code === 'ALREADY_SAVED') { setPaymentInfo('This payment was already saved.'); setPaymentKey((k) => k + 1); }
      else setPaymentError(e);
      if (e.code === 'ALREADY_SAVED' || e.code === 'NETWORK') {
        try {
          setEnrolment(await api.getFee(feeId));
        } catch {
          // Still offline: the "may not have been saved" box stays until a retry gets through.
        }
      }
    } finally {
      setBusy(false);
    }
  };

  const downloadForm = async () => {
    setPaymentError(null);
    try {
      await api.downloadAdmissionForm(enrolment.fee._id);
    } catch (e) {
      setPaymentError(e);
    }
  };

  const admitted = enrolment?.summary.status === 'admitted';

  return (
    <>
      <PageHeader
        title="New admission"
        subtitle="Register the student, agree the fee, then collect the first instalment."
        back={{ href: '/students', label: 'Students' }}
      />
      <StepProgress current={step} />
      <ErrorBanner error={error} />

      {step === 1 && (
        <Card title="Student details" subtitle="Fields marked * are required." icon="user">
          {phoneCheck?.matches?.length > 0 && (
            <Alert tone="warn" title="This mobile number is already registered:" className="mb-5">
              <ul className="mt-1 space-y-1">
                {phoneCheck.matches.map((m) => (
                  <li key={m._id}>
                    {m.regNo} · {m.name} · {m.batchName}{' '}
                    <Link href={`/students/${m._id}`} className={LINK}>Open profile</Link>
                  </li>
                ))}
              </ul>
              <p className="mt-2">Registering a brother or sister? You can continue.</p>
            </Alert>
          )}
          {phoneCheck?.otherCentreCount > 0 && (
            <Alert tone="info" className="mb-5">
              {phoneCheck.otherCentreCount} student(s) with this number at another centre.
            </Alert>
          )}
          <StudentDetailsForm value={form} onChange={setForm} errors={errors} showBatch role={role} />
          <div className="mt-6 flex justify-end border-t border-disabled pt-5">
            <Button onClick={continueToFee} loading={busy}>
              Continue to fee
              <Icon name="chevronRight" className="h-4 w-4" />
            </Button>
          </div>
        </Card>
      )}

      {step === 2 && batch && (
        <Card title="Fee plan" subtitle={batch.name} icon="fees">
          <div className="space-y-6">
            <dl className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-lg border border-disabled bg-hotlightgreen p-4">
                <dt className="text-xs font-semibold uppercase tracking-wide text-muted">Course fee</dt>
                <dd className="mt-1 text-xl font-bold tabular-nums">{formatINR(batch.standardFee)}</dd>
                <dd className="mt-1 text-xs text-muted">Set by the owner for this batch</dd>
              </div>
              <div className="rounded-lg border border-primary/25 bg-primary-8 p-4">
                <dt className="text-xs font-semibold uppercase tracking-wide text-primary">Fee to plan</dt>
                <dd className="mt-1 text-xl font-bold tabular-nums text-primary">{formatINR(planTotal)}</dd>
              </div>
            </dl>
            <section className="rounded-lg border border-disabled p-5">
              <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted">Discount</h3>
              <DiscountFields value={discount} onChange={setDiscount} role={role} />
            </section>
            <section className="rounded-lg border border-disabled p-5">
              <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted">Instalments</h3>
              <InstalmentEditor value={instalments} onChange={setInstalments} total={planTotal} />
            </section>
            {alreadySaved && (
              <Alert tone="ok">
                Already saved. <Link href={`/students?q=${normalisePhone(form.parentPhone)}`} className={LINK}>Find the student</Link>
              </Alert>
            )}
            <div className="flex justify-between gap-2 border-t border-disabled pt-5">
              <Button variant="secondary" icon="chevronLeft" onClick={() => setStep(1)} disabled={busy}>Back</Button>
              <Button onClick={saveStudent} loading={busy}>
                Save and continue to payment
                <Icon name="chevronRight" className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </Card>
      )}

      {step === 3 && student && enrolment && (
        <Card title={admitted ? 'Admission complete' : 'First payment'} subtitle={`${student.name} · Reg. no. ${student.regNo}`} icon={admitted ? 'checkCircle' : 'wallet'}>
          {!admitted && (
            <Alert tone="ok" className="mb-5">
              Saved. Reg. no. {student.regNo} — {STATUS_LABEL[enrolment.summary.status] || 'Awaiting payment'}.
              {enrolment.summary.admissionMessage && ` ${enrolment.summary.admissionMessage}.`}
            </Alert>
          )}
          {warnings.length > 0 && (
            <Alert tone="warn" className="mb-5">
              <ul className="list-disc pl-5">
                {warnings.map((w, i) => <li key={i}>{typeof w === 'string' ? w : w.message}</li>)}
              </ul>
            </Alert>
          )}
          {photoError && <Alert tone="warn" className="mb-5">{photoError}</Alert>}

          {admitted ? (
            <div className="space-y-5">
              <div className="flex items-center gap-4 rounded-lg border border-green/30 bg-green/10 p-5">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-green text-white">
                  <Icon name="check" className="h-6 w-6" strokeWidth={2.6} />
                </span>
                <p className="text-lg font-semibold text-green">Admitted. Reg. no. {student.regNo}</p>
              </div>
              <ErrorBanner error={paymentError} />
              <div className="flex flex-wrap gap-2">
                <Button icon="download" onClick={downloadForm}>Download admission form (PDF)</Button>
                <Button variant="secondary" onClick={() => router.push(`/students/${student._id}`)}>Open student profile</Button>
                <Button variant="secondary" icon="plus" onClick={onNew}>New admission</Button>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              <p className="text-sm text-muted">The admission counts in {enrolment.batch?.name} once the first instalment is paid.</p>
              {paymentInfo && <Alert tone="ok">{paymentInfo}</Alert>}
              <RecordPaymentForm
                key={paymentKey}
                unresolved={unresolvedPayment(enrolment.fee._id)}
                summary={enrolment.summary}
                studentName={student.name}
                role={role}
                onSubmit={recordPayment}
                submitting={busy}
                error={paymentError}
              />
              <div className="border-t border-disabled pt-4">
                <Link href={`/students/${student._id}`} className={`text-sm ${LINK}`}>
                  Skip payment for now
                </Link>
              </div>
            </div>
          )}
        </Card>
      )}
    </>
  );
}

export default function CoachingPage() {
  return <Shell><NewAdmissionPage /></Shell>;
}
