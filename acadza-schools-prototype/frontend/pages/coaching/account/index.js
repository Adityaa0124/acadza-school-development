import { useState } from 'react';
import { api } from '../../../coaching/services/endpoints';
import { TOKEN_KEY } from '../../../coaching/services/api';
import { useSelector } from '../../../coaching/store/hooks';
import { Alert, Avatar, Badge, Button, Card, ErrorBanner, Field, Input, PageHeader } from '@components/Coaching/ui';
import { ROLE_LABEL } from '../../../coaching/utils/format';
import Shell from '@components/Coaching/Shell';

const EMPTY = { currentPassword: '', newPassword: '', repeat: '' };

function AccountPage() {
  const user = useSelector((s) => s.auth.user);
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState(null);
  const [done, setDone] = useState(false);
  const [saving, setSaving] = useState(false);

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  async function onSubmit(e) {
    e.preventDefault();
    setError(null);
    setDone(false);
    if (form.newPassword.length < 8) return setError({ message: 'The new password must be at least 8 characters.' });
    if (form.newPassword !== form.repeat) return setError({ message: 'The new passwords do not match.' });
    setSaving(true);
    try {
      const data = await api.changePassword(form.currentPassword, form.newPassword);
      window.localStorage.setItem(TOKEN_KEY, data.token);
      setForm(EMPTY);
      setDone(true);
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <PageHeader title="Account" subtitle="Change your password." />
      <div className="grid max-w-4xl grid-cols-1 items-start gap-6 lg:grid-cols-[18rem_minmax(0,1fr)]">
        <section className="flex flex-col items-center rounded-lg border border-disabled bg-white p-6 text-center shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
          <Avatar name={user?.name} size="lg" />
          <p className="mt-3 text-lg font-semibold">{user?.name}</p>
          <div className="mt-2"><Badge tone="brand">{ROLE_LABEL[user?.role]}</Badge></div>
        </section>
        <Card title="Change password" icon="lock">
          <ErrorBanner error={error} />
          {done && <Alert tone="ok" role="status" className="mb-4">Password changed.</Alert>}
          <form onSubmit={onSubmit} className="flex flex-col gap-5">
            <Field label="Current password">
              <Input type="password" value={form.currentPassword} onChange={set('currentPassword')} autoComplete="current-password" required />
            </Field>
            <Field label="New password" hint="At least 8 characters.">
              <Input type="password" value={form.newPassword} onChange={set('newPassword')} autoComplete="new-password" required />
            </Field>
            <Field label="Repeat new password">
              <Input type="password" value={form.repeat} onChange={set('repeat')} autoComplete="new-password" required />
            </Field>
            <div className="flex justify-end border-t border-disabled pt-4"><Button type="submit" loading={saving}>Change password</Button></div>
          </form>
        </Card>
      </div>
    </>
  );
}

export default function CoachingPage() {
  return <Shell><AccountPage /></Shell>;
}
