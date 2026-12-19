import { useState } from 'react';
import { Button, Card, Checkbox } from '@components/Coaching/ui';
import { LogStatus } from '@components/Coaching/parents/MessagePreview';

const needsAction = (item) => !item.lastLog || item.lastLog.status === 'failed';

// Every parent of the week with an Open button. onOpen(index) moves the preview to that parent.
export function StatusList({ items, activeIndex, onOpen }) {
  const [onlyOpen, setOnlyOpen] = useState(false);
  const firstFailed = items.findIndex((item) => item.lastLog?.status === 'failed');
  const rows = items
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => !onlyOpen || needsAction(item));

  return (
    <Card
      title="Status"
      actions={(
        <Button variant="secondary" className="min-h-11" disabled={firstFailed < 0} onClick={() => onOpen(firstFailed)}>
          Retry failed
        </Button>
      )}
    >
      <div className="mb-4">
        <Checkbox label="Show only not sent and failed" checked={onlyOpen} onChange={(e) => setOnlyOpen(e.target.checked)} />
      </div>
      {rows.length === 0 ? (
        <p className="text-sm text-muted">Nothing left to send.</p>
      ) : (
        <ul className="divide-y divide-disabled">
          {rows.map(({ item, index }) => (
            <li
              key={item.studentId}
              aria-current={index === activeIndex ? 'true' : undefined}
              className="flex flex-wrap items-center justify-between gap-3 py-3"
            >
              <div className="min-w-0">
                <p className="font-semibold text-black">{item.parentName}</p>
                <p className="text-sm text-muted">{item.name}</p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex flex-col items-start gap-1">
                  <LogStatus log={item.lastLog} />
                  {item.lastLog?.note && <p className="text-xs text-muted">{item.lastLog.note}</p>}
                </div>
                <Button variant="link" className="min-h-11" onClick={() => onOpen(index)}>Open</Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
