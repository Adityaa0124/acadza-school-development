const WHEN = { timeZone: 'Asia/Kolkata', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false };

export function HistoryList({ history }) {
  const rows = [...history].sort((a, b) => new Date(b.at) - new Date(a.at));
  if (rows.length === 0) return <p className="text-sm text-muted">No history yet.</p>;
  return (
    <ol className="relative space-y-4 border-l-2 border-disabled pl-5 text-sm">
      {rows.map((h, i) => (
        <li key={i} className="relative">
          <span className="absolute -left-[27px] top-1 h-3 w-3 rounded-full border-2 border-white bg-primary ring-1 ring-primary/30" aria-hidden="true" />
          <p className="text-xs font-medium tabular-nums text-muted">{new Date(h.at).toLocaleString('en-GB', WHEN)}</p>
          <p className="mt-0.5 text-black">{h.text}</p>
        </li>
      ))}
    </ol>
  );
}
