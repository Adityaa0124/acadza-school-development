import { useState } from 'react';
import { api } from '../../../coaching/services/endpoints';
import { Alert, Badge, Button, Card, ErrorBanner, Modal, StatusBadge, Table } from '@components/Coaching/ui';
import { Icon } from '@components/Coaching/Icon';
import { DiscountFields } from '@components/Coaching/students/DiscountFields';
import { InstalmentEditor } from '@components/Coaching/students/InstalmentEditor';
import { RecordPaymentForm } from '@components/Coaching/students/RecordPaymentForm';
import { formatDate, formatINR, parseRupees } from '../../../coaching/utils/format';
import { submitPayment, unresolvedPayment } from '../../../coaching/utils/paymentAttempt';

const STATE_LABEL = { paid: 'Paid', part_paid: 'Part paid', due: 'Due', overdue: 'Overdue' };
const EMPTY_DISCOUNT = { enabled: true, amount: '', reason: '' };

function discountText(summary, discount) {
  if (summary.discountPending > 0) return `${formatINR(summary.discountPending)} waiting for owner approval`;
  if (discount?.status === 'rejected') return 'Rejected';
  return formatINR(summary.discountApproved);
}

const STATE_TONE = { paid: ['ok', 'check'], part_paid: ['warn', 'hourglass'], due: ['neutral', 'clock'], overdue: ['bad', 'alert'] };

function Stat({ label, value, strong }) {
  return (
    <div className="bg-white px-4 py-3">
      <dt className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</dt>
      <dd className={`mt-1 font-bold tabular-nums ${strong ? 'text-primary' : 'text-black'}`}>{value}</dd>
    </div>
  );
}

export function FeeCard({ enrolment, studentName, role, admissionYear, onChanged, onAdmitted }) {
  const { fee, summary } = enrolment;
  const isOwner = role === 'superadmin';
  const [modal, setModal] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [downloadError, setDownloadError] = useState(null);
  const [instalments, setInstalments] = useState([]);
  const [discount, setDiscount] = useState(EMPTY_DISCOUNT);
  const unresolved = unresolvedPayment(fee._id);

  const hideDiscount = !isOwner && fee.discount?.status === 'approved';
  const closed = summary.status === 'closed_never_paid';

  const openModal = (name) => { setError(null); setModal(name); };
  const close = () => setModal(null);

  // Runs one API action: closes the modal and reloads the student on success.
  const run = async (action, after) => {
    setBusy(true);
    setError(null);
    try {
      const res = await action();
      setModal(null);
      onChanged();
      if (after) after(res);
    } catch (err) {
      setError(err);
      // The save may have reached the server: reload so the payments list shows what was saved.
      if (err.code === 'NETWORK') onChanged();
    } finally {
      setBusy(false);
    }
  };

  // ALREADY_SAVED can only answer a resend of the same unresolved payment, so it means that payment is saved.
  const recordPayment = (payload) => run(
    () => submitPayment(fee._id, payload, (body) => api.recordPayment(fee._id, body))
      .catch((err) => { if (err.code === 'ALREADY_SAVED') return {}; throw err; }),
    (res) => { if (res.admitted) onAdmitted({ feeId: fee._id, academicYear: fee.academicYear }); },
  );

  const openInstalments = () => {
    setInstalments(fee.instalments.map((i) => ({ amount: String(i.amount), dueDate: i.dueDate })));
    openModal('instalments');
  };
  const saveInstalments = () => run(() => api.updateInstalments(
    fee._id,
    instalments.map((row) => ({ amount: parseRupees(row.amount), dueDate: row.dueDate })),
  ));

  const openDiscount = () => {
    setDiscount(EMPTY_DISCOUNT);
    openModal('discount');
  };
  const saveDiscount = () => {
    if (!discount.enabled) { close(); return; }
    const amount = parseRupees(discount.amount);
    if (!amount) { setError(new Error('Enter the discount in whole rupees.')); return; }
    run(() => api.setDiscount(fee._id, amount, discount.reason.trim()));
  };

  const download = () => {
    setDownloadError(null);
    api.downloadAdmissionForm(fee._id).catch((err) => setDownloadError(err));
  };

  const instalmentRows = summary.instalments.map((row, i) => ({ ...row, id: row.index, no: i + 1 }));
  const instalmentColumns = [
    { key: 'no', label: 'No.' },
    { key: 'dueDate', label: 'Due date', render: (r) => formatDate(r.dueDate) },
    { key: 'amount', label: 'Amount', align: 'right', render: (r) => formatINR(r.amount) },
    { key: 'covered', label: 'Received towards it', align: 'right', render: (r) => formatINR(r.covered) },
    { key: 'state', label: 'State', render: (r) => {
      const [tone, icon] = STATE_TONE[r.state] || ['neutral', null];
      return <Badge tone={tone} icon={icon}>{STATE_LABEL[r.state]}</Badge>;
    } },
  ];

  return (
    <Card
      title={`${fee.academicYear} fee`}
      icon="fees"
      actions={<StatusBadge status={summary.status} overdue={summary.isOverdue} />}
    >
      <div className="space-y-5">
        <ErrorBanner error={downloadError} />

        {summary.status === 'part_paid_not_admitted' && (
          <Alert tone="warn">{summary.admissionMessage}</Alert>
        )}

        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-disabled bg-disabled text-sm md:grid-cols-5">
          <Stat label="Course fee" value={formatINR(summary.courseFee)} />
          <Stat label="Discount" value={discountText(summary, fee.discount)} />
          <Stat label="Fee payable" value={formatINR(summary.payable)} />
          <Stat label="Received" value={formatINR(summary.paid)} />
          <Stat label="Pending" value={formatINR(summary.pending)} strong />
        </dl>

        {summary.isOverdue && (
          <Alert tone="bad">Overdue {formatINR(summary.overdueAmount)}</Alert>
        )}
        {summary.planMismatch && (
          <Alert tone="warn">The instalment plan does not add up to the fee any more. Edit instalments.</Alert>
        )}

        <div>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold uppercase tracking-wide text-muted">Instalments</h3>
            <p className="text-sm font-medium">
              {summary.nextDue ? `Next: ${formatINR(summary.nextDue.amount)} due ${formatDate(summary.nextDue.dueDate)}` : 'Fully paid'}
            </p>
          </div>
          <Table columns={instalmentColumns} rows={instalmentRows} empty="No instalments yet." />
        </div>

        {!closed && (
          <div className="flex flex-wrap gap-2 border-t border-disabled pt-5">
            {(summary.pending > 0 || unresolved) && <Button icon="plus" onClick={() => openModal('payment')}>Record payment</Button>}
            <Button variant="secondary" icon="calendar" onClick={openInstalments}>Edit instalments</Button>
            {!hideDiscount && (
              <Button variant="secondary" onClick={openDiscount}>{isOwner ? 'Give discount' : 'Request discount'}</Button>
            )}
            {isOwner && fee.discount?.status === 'pending' && (
              <>
                <Button icon="check" onClick={() => openModal('approve')}>Approve</Button>
                <Button variant="danger" icon="x" onClick={() => openModal('reject')}>Reject</Button>
              </>
            )}
          </div>
        )}

        {!closed && (fee.kind === 'continuation' ? (
          <p className="flex items-start gap-2 text-sm text-muted">
            <Icon name="info" className="mt-0.5 h-4 w-4" />
            Continuing student — not a new admission. The admission form is in the {admissionYear} tab.
          </p>
        ) : (
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <Button variant="secondary" icon="download" onClick={download} disabled={!fee.hasAdmissionForm}>
              Download admission form
            </Button>
            {!fee.hasAdmissionForm && <span className="text-muted">Created when the student is admitted</span>}
          </div>
        ))}
      </div>

      <Modal open={modal === 'payment'} title="Record payment" onClose={close} size="lg">
        <RecordPaymentForm
          summary={summary}
          studentName={studentName}
          role={role}
          unresolved={unresolved}
          onSubmit={recordPayment}
          submitting={busy}
          error={error}
        />
      </Modal>

      <Modal open={modal === 'instalments'} title="Edit instalments" onClose={close} size="lg">
        <div className="space-y-4">
          <ErrorBanner error={error} />
          <Alert tone="info">The admission form keeps the original dates.</Alert>
          <InstalmentEditor value={instalments} onChange={setInstalments} total={summary.payable} />
          <div className="flex justify-end gap-2 border-t border-disabled pt-4">
            <Button variant="secondary" onClick={close}>Cancel</Button>
            <Button onClick={saveInstalments} loading={busy}>Save instalments</Button>
          </div>
        </div>
      </Modal>

      <Modal open={modal === 'discount'} title={isOwner ? 'Give discount' : 'Request discount'} onClose={close}>
        <div className="space-y-4">
          <ErrorBanner error={error} />
          <DiscountFields value={discount} onChange={setDiscount} role={role} />
          <div className="flex justify-end gap-2 border-t border-disabled pt-4">
            <Button variant="secondary" onClick={close}>Cancel</Button>
            <Button onClick={saveDiscount} loading={busy}>{isOwner ? 'Give discount' : 'Request discount'}</Button>
          </div>
        </div>
      </Modal>

      <Modal open={modal === 'approve'} title="Approve discount" onClose={close}>
        <div className="space-y-4 text-sm">
          <ErrorBanner error={error} />
          <p>Approve the discount of {formatINR(summary.discountPending)}? The fee payable goes down by this amount.</p>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={close}>Cancel</Button>
            <Button onClick={() => run(() => api.approveDiscount(fee._id))} loading={busy}>Approve</Button>
          </div>
        </div>
      </Modal>

      <Modal open={modal === 'reject'} title="Reject discount" onClose={close}>
        <div className="space-y-4 text-sm">
          <ErrorBanner error={error} />
          <p>Reject the discount request of {formatINR(summary.discountPending)}? The fee stays the same.</p>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={close}>Cancel</Button>
            <Button variant="danger" onClick={() => run(() => api.rejectDiscount(fee._id))} loading={busy}>Reject</Button>
          </div>
        </div>
      </Modal>
    </Card>
  );
}
