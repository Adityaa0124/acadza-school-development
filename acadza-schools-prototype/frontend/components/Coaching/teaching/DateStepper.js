import { Button, Input } from '@components/Coaching/ui';
import { addDaysISO } from '../../../coaching/utils/format';

export function DateStepper({ date, today, onChange, disabled = false }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="secondary" className="min-h-11" disabled={disabled} onClick={() => onChange(addDaysISO(date, -1))}>‹ Previous day</Button>
      <Input
        type="date"
        aria-label="Attendance date"
        value={date}
        max={today}
        disabled={disabled}
        onChange={(e) => e.target.value && onChange(e.target.value)}
        className="w-auto min-h-11"
      />
      <Button variant="secondary" className="min-h-11" disabled={disabled || date >= today} onClick={() => onChange(addDaysISO(date, 1))}>Next day ›</Button>
    </div>
  );
}
