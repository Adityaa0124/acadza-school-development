import { Icon } from '@components/Coaching/Icon';

const STEPS = [
  ['Student', 'Details and batch'],
  ['Fee', 'Discount and instalments'],
  ['Payment', 'First instalment'],
];

export function StepProgress({ current }) {
  return (
    <ol aria-label="Admission steps" className="mb-6 grid grid-cols-3 overflow-hidden rounded-lg border border-disabled bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
      {STEPS.map(([label, hint], i) => {
        const n = i + 1;
        const done = n < current;
        const active = n === current;
        return (
          <li
            key={label}
            aria-current={active ? 'step' : undefined}
            className={`relative flex items-center gap-3 px-5 py-4 ${i > 0 ? 'border-l border-disabled' : ''} ${active ? 'bg-primary-8' : ''}`}
          >
            <span
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                done ? 'bg-green text-white' : active ? 'bg-primary text-white' : 'border border-disabled bg-white text-muted'
              }`}
            >
              {done ? <Icon name="check" className="h-4 w-4" strokeWidth={3} /> : n}
            </span>
            <span className="min-w-0">
              <span className={`block text-sm font-semibold ${active ? 'text-primary' : done ? 'text-black' : 'text-muted'}`}>
                Step {n}: {label}
                {done && <span className="sr-only"> (done)</span>}
              </span>
              <span className="block truncate text-xs text-muted">{hint}</span>
            </span>
            {active && <span className="absolute inset-x-0 bottom-0 h-0.5 bg-primary" aria-hidden="true" />}
          </li>
        );
      })}
    </ol>
  );
}
