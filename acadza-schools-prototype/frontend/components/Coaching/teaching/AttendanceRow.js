const OPTIONS = [
  { code: 'P', label: 'Present', on: 'bg-green text-white border-transparent' },
  { code: 'A', label: 'Absent', on: 'bg-red text-white border-transparent' },
  { code: 'L', label: 'Late', on: 'bg-secondary text-white border-transparent' },
];

// One student: name, then three big P / A / L buttons (one row on sm and up).
export function AttendanceRow({ row, disabled, onChange }) {
  return (
    <li className="border-b border-disabled px-4 py-3 last:border-0 sm:flex sm:items-center sm:gap-4 sm:px-6">
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold text-black">{row.name}</p>
        <p className="text-xs text-muted">
          {row.regNo}
          {row.leftBatch && <span className="ml-2">Moved to another batch</span>}
        </p>
      </div>
      <div role="radiogroup" aria-label={`Attendance for ${row.name}`} className="mt-2 grid grid-cols-3 gap-2 sm:mt-0 sm:w-72">
        {OPTIONS.map((o) => {
          const on = row.status === o.code;
          return (
            <button
              key={o.code}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={o.label}
              disabled={disabled}
              onClick={() => onChange(o.code)}
              className={`min-h-11 min-w-11 rounded-md border text-lg font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-55 ${on ? o.on : 'border-disabled bg-white text-black hover:bg-hotlightgreen'}`}
            >
              {o.code}
            </button>
          );
        })}
      </div>
    </li>
  );
}
