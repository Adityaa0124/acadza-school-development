import { Button } from '@components/Coaching/ui';
import { weekLabel } from '../../../coaching/utils/teaching';
import { addDaysISO } from '../../../coaching/utils/format';

// value and max are Monday dates ('YYYY-MM-DD'). No API calls.
export function WeekPicker({ value, max, onChange }) {
  const atMax = value >= max;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="secondary" className="min-h-11" onClick={() => onChange(addDaysISO(value, -7))}>‹ Previous week</Button>
      <p className="min-w-[10rem] flex-1 text-center text-sm font-semibold text-black tabular-nums">{weekLabel(value)}</p>
      <Button variant="secondary" className="min-h-11" disabled={atMax} onClick={() => onChange(addDaysISO(value, 7))}>Next week ›</Button>
    </div>
  );
}
