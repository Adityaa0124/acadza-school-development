import { useState } from 'react';
import { Alert, Button, ErrorBanner, Field, Input, Modal } from '@components/Coaching/ui';
import { METHOD_LABEL, formatDate, formatINR, parseRupees, todayIST } from '../../../coaching/utils/format';
import { paymentMinDate } from '../../../coaching/utils/admission';

const METHODS = ['cash', 'cheque', 'transfer', 'online'];

export function RecordPaymentForm({ summary, studentName, role, unresolved, onSubmit, submitting, error }) {
  const [amount, setAmount] = useState('');
  const [paidOn, setPaidOn] = useState(() => todayIST());
  const [method, setMethod] = useState('cash');
  const [reference, setReference] = useState('');
  const [amountError, setAmountError] = useState('');
  const [confirming, setConfirming] = useState(null);

  const typed = parseRupees(amount);
  const pendingAfter = typed === null ? '-' : formatINR(summary.pending - typed);

  const review = (e) => {
    e.preventDefault();
    let message = '';
    if (typed === null || typed <= 0) message = 'Enter the amount in whole rupees, more than zero.';
    else if (typed > summary.pending) message = `More than the pending ${formatINR(summary.pending)}`;
    setAmountError(message);
    if (message) return;
    setConfirming({ amount: typed, paidOn, method, reference: reference.trim() });
  };

  const confirm = () => {
    const payload = confirming;
    setConfirming(null);
    onSubmit(payload);
  };

  // An earlier payment may or may not have been saved: only that exact payment can be sent again.
  if (unresolved) {
    return (
      <div className="max-w-2xl space-y-5 text-sm">
        <ErrorBanner error={error} />
        <Alert tone="warn" title="This payment may not have been saved">
          {`${formatINR(unresolved.amount)} by ${METHOD_LABEL[unresolved.method]} on ${formatDate(unresolved.paidOn)}${unresolved.reference ? ` (${unresolved.reference})` : ''}. `}
          Check the payments list. Try again sends this same payment; it is saved only once.
        </Alert>
        <div className="flex justify-end">
          <Button onClick={() => onSubmit(unresolved)} loading={submitting} disabled={submitting}>Try again</Button>
        </div>
      </div>
    );
  }

  return (
    <>
    <form onSubmit={review} className="max-w-2xl space-y-5">
      <ErrorBanner error={error} />
      <dl className="grid grid-cols-3 overflow-hidden rounded-lg border border-disabled bg-hotlightgreen text-sm">
        {[['Payable', summary.payable], ['Paid', summary.paid], ['Pending', summary.pending]].map(([label, value], i) => (
          <div key={label} className={`px-4 py-3 ${i > 0 ? 'border-l border-disabled' : ''}`}>
            <dt className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</dt>
            <dd className={`mt-0.5 text-base font-bold tabular-nums ${label === 'Pending' ? 'text-primary' : ''}`}>{formatINR(value)}</dd>
          </div>
        ))}
      </dl>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Amount (₹) *" error={amountError}>
          <Input inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </Field>
        <Field label="Payment date *">
          <Input type="date" required value={paidOn} max={todayIST()} min={paymentMinDate(role) || undefined}
            onChange={(e) => setPaidOn(e.target.value)} />
        </Field>
      </div>

      <fieldset className="text-sm">
        <legend className="mb-1.5 font-semibold">Method</legend>
        <div className="flex flex-wrap gap-2">
          {METHODS.map((m) => (
            <label
              key={m}
              className={`flex items-center gap-2 rounded-md border px-3 py-2 font-medium transition-colors focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-primary ${method === m ? 'border-primary bg-primary-8 text-primary' : 'border-disabled bg-white hover:bg-hotlightgreen'}`}
            >
              <input type="radio" name="method" value={m} checked={method === m} onChange={() => setMethod(m)} className="h-4 w-4" />
              {METHOD_LABEL[m]}
            </label>
          ))}
        </div>
      </fieldset>

      <Field label="Reference / remarks">
        <Input maxLength={100} value={reference} onChange={(e) => setReference(e.target.value)} />
      </Field>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-disabled pt-4">
        <p className="text-sm text-muted">Pending after this payment: <span className="font-semibold tabular-nums text-black">{pendingAfter}</span></p>
        <Button type="submit" loading={submitting} disabled={submitting}>Record payment</Button>
      </div>
    </form>

    <Modal open={confirming !== null} title="Confirm payment" onClose={() => setConfirming(null)}>
      {confirming && (
        <div className="space-y-5 text-sm">
          <div className="rounded-lg border border-primary/25 bg-primary-8 p-4 text-center">
            <p className="text-xs font-semibold uppercase tracking-wide text-primary">Amount</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-primary">{formatINR(confirming.amount)}</p>
          </div>
          <p>
            Record {formatINR(confirming.amount)} received by {METHOD_LABEL[confirming.method]} on{' '}
            {formatDate(confirming.paidOn)} for {studentName}?
            {['awaiting_payment', 'part_paid_not_admitted'].includes(summary.status) && ' This admits the student if it completes the first instalment.'}
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setConfirming(null)}>Cancel</Button>
            <Button onClick={confirm} loading={submitting} disabled={submitting}>Confirm</Button>
          </div>
        </div>
      )}
    </Modal>
    </>
  );
}
