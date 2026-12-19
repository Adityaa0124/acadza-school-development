export function ProgressCell({ admitted, target }) {
  if (target === null || target === undefined) return <span className="tabular-nums">{admitted}</span>;
  const pct = target > 0 ? Math.min(100, Math.round((admitted / target) * 100)) : 0;
  const reached = target > 0 && admitted >= target;
  return (
    <div className="flex items-center gap-3">
      <div
        className="h-2 w-28 overflow-hidden rounded-full bg-hotlightgreen"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={target}
        aria-valuenow={Math.min(admitted, target)}
        aria-label={`${admitted} of ${target} admitted`}
      >
        <div className={`h-full rounded-full ${reached ? 'bg-green' : 'bg-primary'}`} style={{ width: `${pct}%` }} />
      </div>
      <span className="whitespace-nowrap text-sm font-semibold tabular-nums">
        {admitted} / {target}
      </span>
    </div>
  );
}
