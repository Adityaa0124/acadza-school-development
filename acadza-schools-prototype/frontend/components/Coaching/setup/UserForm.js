import { useState } from 'react';
import { Button, ErrorBanner, Field, Input, Select } from '@components/Coaching/ui';
import { api } from '../../../coaching/services/endpoints';
import { generatePassword, fieldErrorsFrom } from '../../../coaching/utils/setup';

const TAKEN_MESSAGES = {
  USERNAME_TAKEN: ['username', 'That username is already in use'],
  PHONE_TAKEN: ['phone', 'That mobile number is already in use'],
};

// Create mode when `user` is missing. Edit mode: `self` hides the centre field (owner's own row).
export function UserForm({ user, centres, self = false, onSaved, onCancel }) {
  const editing = !!user;
  const [name, setName] = useState(user?.name || '');
  const [role, setRole] = useState('staff');
  const isStaff = editing ? user.role === 'staff' : role === 'staff';
  const [username, setUsername] = useState('');
  const [phone, setPhone] = useState(user?.phone || '');
  const [centreId, setCentreId] = useState(user?.centreId || '');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  async function submit(e) {
    e.preventDefault();
    const next = {};
    if (!name.trim()) next.name = 'Enter the name';
    if (!editing && !username.trim()) next.username = 'Enter a username';
    if (!editing && password.length < 8) next.password = 'Use at least 8 characters';
    if (isStaff && !self && !centreId) next.centreId = 'Choose the centre for this staff member';
    if (Object.keys(next).length) { setErrors(next); return; }

    setSaving(true); setError(null); setErrors({});
    try {
      if (editing) {
        const body = { name: name.trim(), phone: phone.trim() || null };
        if (!self) body.centreId = centreId || null;
        await api.updateUser(user._id, body);
      } else {
        const body = { name: name.trim(), username: username.trim(), password, role };
        if (phone.trim()) body.phone = phone.trim();
        if (centreId) body.centreId = centreId;
        await api.createUser(body);
      }
      onSaved();
    } catch (err) {
      const fields = fieldErrorsFrom(err);
      if (TAKEN_MESSAGES[err.code]) {
        const [field, message] = TAKEN_MESSAGES[err.code];
        setErrors({ [field]: message });
      } else if (Object.keys(fields).length) {
        setErrors(fields);
      } else {
        setError(err);
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <ErrorBanner error={error} />
      <Field label="Name" error={errors.name}>
        <Input value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      {!editing && (
        <Field label="Username" error={errors.username}>
          <Input value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="off" />
        </Field>
      )}
      <Field label="Mobile (optional)" error={errors.phone}>
        <Input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" />
      </Field>
      {!editing && (
        <Field label="Role" error={errors.role}>
          <Select value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="staff">Staff</option>
            <option value="teacher">Teacher</option>
          </Select>
        </Field>
      )}
      {!self && (
        <Field
          label={isStaff ? 'Centre' : 'Centre (optional)'}
          error={errors.centreId}
        >
          <Select value={centreId} onChange={(e) => setCentreId(e.target.value)}>
            <option value="">{isStaff ? 'Choose a centre' : 'No centre'}</option>
            {centres.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
          </Select>
        </Field>
      )}
      {!editing && (
        <Field label="Password (at least 8 characters)" error={errors.password} hint="Tell the person this password once. It is shown in plain text here.">
          <div className="flex gap-2">
            <Input type="text" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="off" />
            <Button variant="secondary" type="button" onClick={() => setPassword(generatePassword())}>Generate</Button>
          </div>
        </Field>
      )}
      <div className="flex justify-end gap-2 border-t border-disabled pt-4">
        <Button variant="secondary" type="button" onClick={onCancel}>Cancel</Button>
        <Button type="submit" loading={saving}>{editing ? 'Save changes' : 'Create account'}</Button>
      </div>
    </form>
  );
}
