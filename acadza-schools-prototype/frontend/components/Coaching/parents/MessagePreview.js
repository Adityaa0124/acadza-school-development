import { Badge, Card } from '@components/Coaching/ui';
import { MESSAGE_STATUS_LABEL } from '../../../coaching/utils/teaching';

const TONE = { sent: 'ok', failed: 'bad' };

function timeIST(iso) {
  return new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
}

// Newest log of one parent's message: status, who and when.
export function LogStatus({ log }) {
  if (!log) return <Badge tone="neutral">{MESSAGE_STATUS_LABEL.not_sent}</Badge>;
  const detail = [log.by?.name && `by ${log.by.name}`, `at ${timeIST(log.at)}`].filter(Boolean).join(' ');
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <Badge tone={TONE[log.status]}>{MESSAGE_STATUS_LABEL[log.status]}</Badge>
      <span className="text-xs text-muted">{detail}</span>
    </span>
  );
}

// Shows the message exactly as the parent will receive it. The text comes from the server.
export function MessagePreview({ item, index, total, batchName }) {
  return (
    <Card
      title="Preview before sending"
      actions={<span className="text-sm font-semibold tabular-nums text-muted">{`${index + 1} of ${total}`}</span>}
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-bold text-black">{item.parentName}</p>
            <p className="text-sm text-muted">{`${item.name} · ${batchName}`}</p>
            <p className="text-sm tabular-nums text-muted">
              {item.to ? `WhatsApp ${item.to.slice(0, 5)} ${item.to.slice(5)}` : 'No WhatsApp number'}
            </p>
          </div>
          <LogStatus log={item.lastLog} />
        </div>
        <div className="rounded-lg border border-disabled bg-hotlightgreen p-4">
          <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-black">{item.text}</pre>
        </div>
      </div>
    </Card>
  );
}
