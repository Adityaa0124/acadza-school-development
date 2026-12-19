import { useEffect, useState } from 'react';
import { useSelector } from '../../../coaching/store/hooks';
import { RequireRole } from '@components/Coaching/RequireRole';
import { UserForm } from '@components/Coaching/setup/UserForm';
import { Alert, Avatar, Badge, Button, Card, EmptyState, ErrorBanner, Field, Input, Modal, PageHeader, Spinner, Table } from '@components/Coaching/ui';
import { api } from '../../../coaching/services/endpoints';
import { ROLE_LABEL, formatDate } from '../../../coaching/utils/format';
import { generatePassword } from '../../../coaching/utils/setup';
import Shell from '@components/Coaching/Shell';

const ROLE_TONE = { superadmin: 'brand', staff: 'info', teacher: 'neutral' };

function ResetPasswordModal({ user, onClose }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [done, setDone] = useState(false);
  const [saving, setSaving] = useState(false);

  async function submit(e) {
    e.preventDefault();
    if (password.length < 8) { setError({ message: 'Use at least 8 characters' }); return; }
    setSaving(true); setError(null);
    try {
      await api.resetPassword(user._id, password);
      setDone(true);
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open title={`Reset password for ${user.name}`} onClose={onClose}>
      {done ? (
        <div className="space-y-4">
          <Alert tone="ok">Password changed. The person must sign in again.</Alert>
          <div className="flex justify-end"><Button onClick={onClose}>Close</Button></div>
        </div>
      ) : (
        <form onSubmit={submit} noValidate className="space-y-4">
          <ErrorBanner error={error} />
          <Field label="New password (at least 8 characters)">
            <div className="flex gap-2">
              <Input type="text" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="off" />
              <Button variant="secondary" type="button" onClick={() => setPassword(generatePassword())}>Generate</Button>
            </div>
          </Field>
          <div className="flex justify-end gap-2 border-t border-disabled pt-4">
            <Button variant="secondary" type="button" onClick={onClose}>Cancel</Button>
            <Button type="submit" loading={saving}>Change password</Button>
          </div>
        </form>
      )}
    </Modal>
  );
}

function StaffContent() {
  const me = useSelector((s) => s.auth.user);
  const [users, setUsers] = useState(null);
  const [centres, setCentres] = useState([]);
  const [version, setVersion] = useState(0);
  const [error, setError] = useState(null);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState(null);
  const [blocking, setBlocking] = useState(null);
  const [resetting, setResetting] = useState(null);

  const reload = () => setVersion((v) => v + 1);

  useEffect(() => {
    let active = true;
    Promise.all([api.listUsers(), api.listCentres()])
      .then(([u, c]) => { if (active) { setUsers(u.users); setCentres(c.centres); } })
      .catch((err) => { if (active) setError(err); });
    return () => { active = false; };
  }, [version]);

  const centreName = (id) => centres.find((c) => c._id === id)?.name || '-';

  async function setBlocked(user, isBlocked) {
    setError(null);
    try {
      await api.updateUser(user._id, { isBlocked });
      setBlocking(null);
      reload();
    } catch (err) {
      setError(err);
    }
  }

  const columns = [
    { key: 'name', label: 'Name', render: (u) => (
      <span className="flex items-center gap-3">
        <Avatar name={u.name} size="sm" />
        <span className="font-semibold">{u.name}</span>
      </span>
    ) },
    { key: 'username', label: 'Username', render: (u) => <span className="text-muted">{u.username}</span> },
    { key: 'phone', label: 'Mobile', render: (u) => u.phone || '-' },
    { key: 'role', label: 'Role', render: (u) => <Badge tone={ROLE_TONE[u.role] || 'neutral'}>{ROLE_LABEL[u.role] || u.role}</Badge> },
    { key: 'centre', label: 'Centre', render: (u) => centreName(u.centreId) },
    { key: 'status', label: 'Status', render: (u) => (u.isBlocked
      ? <Badge tone="bad" icon="lock">Blocked</Badge>
      : <Badge tone="ok" icon="check">Active</Badge>) },
    { key: 'lastActive', label: 'Last active', render: (u) => formatDate(u.lastActive) },
    { key: 'actions', label: '', align: 'right', render: (u) => {
      const self = u._id === me?._id;
      return (
        <span className="inline-flex gap-3">
          <Button variant="link" size="sm" onClick={() => setEditing(u)}>Edit</Button>
          {!self && (
            <Button
              variant={u.isBlocked ? 'link' : 'dangerLink'}
              size="sm"
              onClick={() => (u.isBlocked ? setBlocked(u, false) : setBlocking(u))}
            >
              {u.isBlocked ? 'Unblock' : 'Block'}
            </Button>
          )}
          {!self && <Button variant="link" size="sm" onClick={() => setResetting(u)}>Reset password</Button>}
        </span>
      );
    } },
  ];

  return (
    <>
      <PageHeader
        title="Staff accounts"
        subtitle="Staff and teachers sign in with their own username and password."
        actions={<Button icon="plus" onClick={() => setCreating(true)}>Add staff or teacher</Button>}
      />
      <ErrorBanner error={error} />

      {!users ? <Spinner /> : users.length === 0 ? (
        <EmptyState
          icon="staff"
          title="No staff or teacher accounts yet."
          action={<Button icon="plus" onClick={() => setCreating(true)}>Add staff or teacher</Button>}
        />
      ) : (
        <Card flush>
          <Table
            columns={columns}
            rows={users.map((u) => ({ ...u, id: u._id }))}
            empty="No staff or teacher accounts yet."
          />
        </Card>
      )}

      <Modal open={creating} title="Add staff or teacher" onClose={() => setCreating(false)}>
        {creating && (
          <UserForm
            centres={centres}
            onCancel={() => setCreating(false)}
            onSaved={() => { setCreating(false); reload(); }}
          />
        )}
      </Modal>

      <Modal open={!!editing} title={`Edit ${editing?.name || ''}`} onClose={() => setEditing(null)}>
        {editing && (
          <UserForm
            user={editing}
            centres={centres}
            self={editing._id === me?._id}
            onCancel={() => setEditing(null)}
            onSaved={() => { setEditing(null); reload(); }}
          />
        )}
      </Modal>

      <Modal open={!!blocking} title="Block account" onClose={() => setBlocking(null)}>
        <Alert tone="warn" className="mb-4">Block {blocking?.name}? They will be signed out immediately.</Alert>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setBlocking(null)}>Cancel</Button>
          <Button variant="danger" onClick={() => setBlocked(blocking, true)}>Block</Button>
        </div>
      </Modal>

      {resetting && <ResetPasswordModal user={resetting} onClose={() => setResetting(null)} />}
    </>
  );
}

function StaffPage() {
  return (
    <RequireRole roles={['superadmin']}>
      <StaffContent />
    </RequireRole>
  );
}

export default function CoachingPage() {
  return <Shell><StaffPage /></Shell>;
}
