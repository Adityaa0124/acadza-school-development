import { Checkbox, Field, Input } from '@components/Coaching/ui';
import { Icon } from '@components/Coaching/Icon';

export function DiscountFields({ value, onChange, role }) {
  const set = (patch) => onChange({ ...value, ...patch });

  return (
    <div className="space-y-4">
      <Checkbox
        label={<span className="font-semibold">Give a discount</span>}
        checked={value.enabled}
        onChange={(e) => set({ enabled: e.target.checked })}
      />
      {value.enabled && (
        <>
          <div className="grid gap-4 md:grid-cols-[1fr_2fr]">
            <Field label="Discount amount">
              <Input inputMode="numeric" value={value.amount} onChange={(e) => set({ amount: e.target.value })} />
            </Field>
            <Field label="Reason">
              <Input value={value.reason} onChange={(e) => set({ reason: e.target.value })} />
            </Field>
          </div>
          <p className="flex items-start gap-1.5 text-xs text-muted">
            <Icon name="info" className="mt-px h-3.5 w-3.5" />
            {role === 'superadmin'
              ? 'Applied immediately.'
              : 'Sent to the owner for approval. Plan the full fee: the discount applies after the owner approves it.'}
          </p>
        </>
      )}
    </div>
  );
}
