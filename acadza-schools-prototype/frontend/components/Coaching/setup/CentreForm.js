import { useState } from 'react';
import { Button, ErrorBanner, Field, Input } from '@components/Coaching/ui';
import { api } from '../../../coaching/services/endpoints';
import { fieldErrorsFrom } from '../../../coaching/utils/setup';

export function CentreForm({ centre, onSaved, onCancel }) {
  const [name, setName] = useState(centre?.name || '');
  const [address, setAddress] = useState(centre?.address || '');
  const [errors, setErrors] = useState({});
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  async function submit(e) {
    e.preventDefault();
    if (!name.trim()) { setErrors({ name: 'Enter the centre name' }); return; }
    setSaving(true); setError(null); setErrors({});
    const body = { name: name.trim(), address: address.trim() };
    try {
      if (centre) await api.updateCentre(centre._id, body);
      else await api.createCentre(body);
      onSaved();
    } catch (err) {
      const fields = fieldErrorsFrom(err);
      if (Object.keys(fields).length) setErrors(fields); else setError(err);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <ErrorBanner error={error} />
      <Field label="Centre name" error={errors.name}>
        <Input value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field label="Address (optional)" error={errors.address}>
        <Input value={address} onChange={(e) => setAddress(e.target.value)} />
      </Field>
      <div className="flex justify-end gap-2 border-t border-disabled pt-4">
        <Button variant="secondary" type="button" onClick={onCancel}>Cancel</Button>
        <Button type="submit" loading={saving}>Save centre</Button>
      </div>
    </form>
  );
}
