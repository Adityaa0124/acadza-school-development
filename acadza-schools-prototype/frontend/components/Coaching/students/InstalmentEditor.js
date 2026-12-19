import { Button, Field, Input } from '@components/Coaching/ui';
import { Icon } from '@components/Coaching/Icon';
import { formatINR, parseRupees, todayIST } from '../../../coaching/utils/format';
import { splitIntoThree } from '../../../coaching/utils/admission';

const MAX_INSTALMENTS = 3;

export function InstalmentEditor({ value, onChange, total }) {
  const planned = value.reduce((sum, row) => sum + (parseRupees(row.amount) || 0), 0);
  const update = (index, patch) => onChange(value.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  const remove = (index) => onChange(value.filter((_, i) => i !== index));
  const add = () => onChange([...value, { amount: '', dueDate: '' }]);
  const split = () => { if (total > 0) onChange(splitIntoThree(total, todayIST())); };
  const matches = planned === total;

  return (
    <div className="space-y-4">
      <div className="space-y-3">
        {value.map((row, i) => (
          <div key={i} className="grid gap-3 rounded-lg border border-disabled bg-hotlightgreen p-3 md:grid-cols-[2rem_1fr_1fr_auto] md:items-end">
            <span className="hidden h-10 w-8 items-center justify-center text-sm font-bold text-primary md:flex" aria-hidden="true">{i + 1}</span>
            <Field label={`Instalment ${i + 1} amount`}>
              <Input inputMode="numeric" value={row.amount} onChange={(e) => update(i, { amount: e.target.value })} />
            </Field>
            <Field label={`Instalment ${i + 1} due date`}>
              <Input type="date" value={row.dueDate} onChange={(e) => update(i, { dueDate: e.target.value })} />
            </Field>
            <Button type="button" variant="ghost" onClick={() => remove(i)} disabled={value.length === 1} aria-label={`Remove instalment ${i + 1}`}>
              <Icon name="x" className="h-4 w-4" />
              Remove
            </Button>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="secondary" size="sm" icon="plus" onClick={add} disabled={value.length >= MAX_INSTALMENTS}>
            Add instalment
          </Button>
          <Button type="button" variant="secondary" size="sm" onClick={split}>Split into 3</Button>
        </div>
        <p className={`flex items-center gap-1.5 text-sm font-semibold ${matches ? 'text-green' : 'text-black'}`}>
          {matches && <Icon name="checkCircle" className="h-4 w-4" />}
          Planned {formatINR(planned)} of {formatINR(total)}
        </p>
      </div>
      {!matches && (
        <p role="alert" className="flex items-center gap-1.5 text-sm font-medium text-red">
          <Icon name="alert" className="h-4 w-4" />
          Instalments must add up to {formatINR(total)}
        </p>
      )}
    </div>
  );
}
