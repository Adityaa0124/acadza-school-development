import { useState } from 'react';
import { Alert, Button, Field, Input, Modal } from '@components/Coaching/ui';
import { openLink } from '../../../coaching/utils/teaching';

// Open WhatsApp, then Mark as sent or Could not send. Parents remount this with a key per item, so the steps reset.
export function SendButtons({ link, text, saving, onLog }) {
  const [opened, setOpened] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [copied, setCopied] = useState(false);
  const [failOpen, setFailOpen] = useState(false);
  const [note, setNote] = useState('');

  if (!link) {
    return (
      <div>
        <Button className="min-h-11" disabled>Open WhatsApp</Button>
        <p className="mt-2 text-sm text-muted">No valid WhatsApp number for this parent. Fix it on the student profile.</p>
      </div>
    );
  }

  function open() {
    setBlocked(!openLink(link));
    setOpened(true);
  }

  function copy() {
    navigator.clipboard?.writeText(text).then(() => setCopied(true)).catch(() => {});
  }

  function sendFailed() {
    setFailOpen(false);
    onLog('failed', note.trim());
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3">
        <Button className="min-h-11" onClick={open}>Open WhatsApp</Button>
        {opened && (
          <>
            <Button className="min-h-11" loading={saving} onClick={() => onLog('sent')}>Mark as sent</Button>
            <Button variant="secondary" className="min-h-11" disabled={saving} onClick={() => setFailOpen(true)}>Could not send</Button>
          </>
        )}
      </div>

      {blocked && (
        <Alert
          tone="warn"
          actions={<Button variant="secondary" className="min-h-11" onClick={copy}>{copied ? 'Copied' : 'Copy message'}</Button>}
        >
          Your browser blocked WhatsApp from opening. Allow pop-ups for this site, or copy the message.
        </Alert>
      )}

      <Modal open={failOpen} title="Could not send" onClose={() => setFailOpen(false)}>
        <div className="space-y-5">
          <Field label="Note (optional)" hint="For example: Number not on WhatsApp">
            <Input value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} />
          </Field>
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" className="min-h-11" onClick={() => setFailOpen(false)}>Cancel</Button>
            <Button variant="danger" className="min-h-11" loading={saving} onClick={sendFailed}>Mark as could not send</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
