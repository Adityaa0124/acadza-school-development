import { Button } from '@components/Coaching/ui';
import { previousMonth } from '../../../coaching/utils/teaching';
import { monthLabel } from '../../../coaching/utils/format';

function nextMonth(month) {
  const [y, m] = month.split('-').map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
}

// value and max are 'YYYY-MM'. No API calls.
export function MonthPicker({ value, max, onChange }) {
  const atMax = value >= max;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="secondary" className="min-h-11" onClick={() => onChange(previousMonth(value))}>‹ Previous month</Button>
      <p className="min-w-[10rem] flex-1 text-center text-sm font-semibold text-black">{monthLabel(value)}</p>
      <Button variant="secondary" className="min-h-11" disabled={atMax} onClick={() => onChange(nextMonth(value))}>Next month ›</Button>
    </div>
  );
}
