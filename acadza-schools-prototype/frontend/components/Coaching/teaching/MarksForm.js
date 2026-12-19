import { Button, Field, Input } from '@components/Coaching/ui';
import { parseMarks } from '../../../coaching/utils/teaching';
import { todayIST } from '../../../coaching/utils/format';

export const SUBJECTS = ['Physics', 'Chemistry', 'Mathematics', 'Biology'];

export function maxMarksOk(text) {
  const n = Number(text);
  return /^\d+$/.test(String(text)) && n >= 1 && n <= 1000;
}

// Controlled form for one test: details, then one marks input per student.
// The page owns the state; this component only shows it and reports changes.
// ready=false while the student list for the chosen date is still loading.
export function MarksForm({ form, onFormChange, rows, onMarkChange, canEdit, saving, onSave, ready = true }) {
  const maxOk = maxMarksOk(form.maxMarks);
  const max = Number(form.maxMarks);
  const parsed = rows.map((r) => ({ row: r, result: maxOk ? parseMarks(r.text, max) : { ok: true, value: null } }));
  const entered = parsed.filter((p) => p.result.ok && p.result.value !== null).length;
  const absent = parsed.filter((p) => p.result.ok && p.result.value === null).length;
  const allValid = parsed.every((p) => p.result.ok);
  const detailsOk = form.name.trim() && form.subject.trim() && form.date && maxOk;
  const disabled = !canEdit || saving;
  const canSave = !disabled && ready && detailsOk && allValid;

  return (
    <div className="pb-24 sm:pb-0">
      <div className="mb-5 grid gap-4 sm:grid-cols-2">
        <Field label="Test name">
          <Input value={form.name} maxLength={80} disabled={disabled} placeholder="e.g. Unit Test 04" onChange={(e) => onFormChange({ name: e.target.value })} />
        </Field>
        <Field label="Date">
          <Input type="date" value={form.date} max={todayIST()} disabled={disabled} onChange={(e) => e.target.value && onFormChange({ date: e.target.value })} />
        </Field>
        <Field label="Subject">
          <Input list="test-subjects" value={form.subject} maxLength={40} disabled={disabled} onChange={(e) => onFormChange({ subject: e.target.value })} />
          <datalist id="test-subjects">
            {SUBJECTS.map((s) => <option key={s} value={s} />)}
          </datalist>
        </Field>
        <Field label="Maximum marks" error={form.maxMarks !== '' && !maxOk ? 'Enter a whole number from 1 to 1000' : null}>
          <Input inputMode="numeric" value={form.maxMarks} maxLength={4} disabled={disabled} className="w-32" onChange={(e) => onFormChange({ maxMarks: e.target.value })} />
        </Field>
        <Field label="Remark for the group (optional)" className="sm:col-span-2">
          <Input value={form.remark} maxLength={300} disabled={disabled} onChange={(e) => onFormChange({ remark: e.target.value })} />
        </Field>
      </div>

      <p className="mb-3 text-sm font-semibold text-black tabular-nums">{`Entered ${entered} · Absent ${absent}`}</p>
      <ul className="overflow-hidden rounded-lg border border-disabled bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
        {parsed.map(({ row, result }) => {
          const error = result.ok ? null : result.error;
          return (
            <li key={row.studentId} className="border-b border-disabled px-4 py-3 last:border-0 sm:px-6">
              <div className="flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-black">{row.name}</p>
                  <p className="text-xs text-muted">
                    {row.leftBatch && <span className="mr-2">Moved to another batch</span>}
                    {row.percent !== null && row.percent !== undefined && <span>{`${row.percent}%`}</span>}
                    {row.text === '' && <span className="ml-1 rounded bg-hotlightgreen px-1.5 py-0.5 font-semibold">Absent</span>}
                  </p>
                </div>
                <Input
                  inputMode="decimal"
                  aria-label={`Marks for ${row.name}`}
                  placeholder="Absent"
                  value={row.text}
                  disabled={disabled}
                  aria-invalid={error ? true : undefined}
                  onChange={(e) => onMarkChange(row.studentId, e.target.value)}
                  className="w-24 min-h-11 text-right text-base"
                />
                <span className="w-12 shrink-0 text-sm text-muted tabular-nums">{`/ ${form.maxMarks || '-'}`}</span>
              </div>
              {error && <p role="alert" className="mt-1.5 text-xs font-medium text-red">{error}</p>}
            </li>
          );
        })}
      </ul>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-disabled bg-white px-4 py-3 shadow-[0_1px_2px_rgba(16,24,40,0.04)] sm:sticky sm:bottom-0 sm:z-0 sm:mt-4 sm:rounded-lg sm:border">
        <Button className="min-h-11 w-full sm:w-auto" onClick={onSave} disabled={!canSave} loading={saving}>Save marks</Button>
      </div>
    </div>
  );
}
