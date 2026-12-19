import { Button } from '@components/Coaching/ui';

// Fixed at the bottom on phones, sticky at the bottom of its card on desktop.
export function StickySaveBar({ marked, total, label, disabled, saving, onSave }) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-20 flex items-center justify-between gap-3 border-t border-disabled bg-white px-4 py-3 shadow-[0_1px_2px_rgba(16,24,40,0.04)] sm:sticky sm:bottom-0 sm:z-0 sm:rounded-b-lg">
      <p className="text-sm font-semibold text-black tabular-nums">{`${marked} of ${total} marked`}</p>
      <Button className="min-h-11" onClick={onSave} disabled={disabled} loading={saving}>{label}</Button>
    </div>
  );
}
