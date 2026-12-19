import { Icon } from '@components/Coaching/Icon';

const ICON_TONES = {
  brand: 'bg-primary-8 text-primary',
  ok: 'bg-green/10 text-green',
  warn: 'bg-secondary/10 text-secondary',
  bad: 'bg-red/10 text-red',
  info: 'bg-primary-8 text-primary',
};

export function StatTile({ label, value, hint, icon, tone = 'brand' }) {
  return (
    <div className="min-w-0 rounded-lg border border-disabled bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
      <div className="flex items-center gap-2.5">
        {icon && (
          <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md ${ICON_TONES[tone]}`}>
            <Icon name={icon} className="h-[18px] w-[18px]" />
          </span>
        )}
        <p className="truncate text-xs font-semibold uppercase tracking-wide text-muted">{label}</p>
      </div>
      <p className="mt-3 text-[26px] font-bold leading-none tabular-nums text-black">{value}</p>
      {hint && <p className="mt-2 text-xs text-muted">{hint}</p>}
    </div>
  );
}
