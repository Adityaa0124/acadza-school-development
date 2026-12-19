import { useEffect, useState } from 'react';
import { useDispatch } from '../../../coaching/store/hooks';
import { RequireRole } from '@components/Coaching/RequireRole';
import { Alert, Button, Card, ErrorBanner, Field, ImageUpload, Input, PageHeader, Spinner } from '@components/Coaching/ui';
import { BrandMark } from '@components/Coaching/BrandMark';
import { Icon } from '@components/Coaching/Icon';
import { api } from '../../../coaching/services/endpoints';
import { loadSettings } from '../../../coaching/store/authSlice';
import Shell from '@components/Coaching/Shell';

const MAX_LOGO_BYTES = 2 * 1024 * 1024;

function SettingsContent() {
  const dispatch = useDispatch();
  const [info, setInfo] = useState(null);
  const [name, setName] = useState('');
  const [nameError, setNameError] = useState(null);
  const [logoVersion, setLogoVersion] = useState(0);
  const [logoError, setLogoError] = useState(null);
  const [error, setError] = useState(null);
  const [message, setMessage] = useState(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let active = true;
    api.publicSettings()
      .then((s) => { if (active) { setInfo(s); setName(s.coachingName || ''); } })
      .catch((err) => { if (active) setError(err); });
    return () => { active = false; };
  }, [version]);

  async function saveName(e) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) { setNameError('Enter the coaching name'); return; }
    if (trimmed.length > 120) { setNameError('Use 120 characters or fewer'); return; }
    setSaving(true); setError(null); setNameError(null); setMessage(null);
    try {
      await api.updateSettings(trimmed);
      dispatch(loadSettings());
      setMessage('Saved.');
      setVersion((v) => v + 1);
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  }

  async function uploadLogo(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setLogoError(null); setError(null); setMessage(null);
    if (file.size > MAX_LOGO_BYTES) { setLogoError('Logo must be under 2 MB'); return; }
    setUploading(true);
    try {
      await api.uploadLogo(file);
      dispatch(loadSettings());
      setLogoVersion(Date.now());
      setMessage('Logo saved.');
      setVersion((v) => v + 1);
    } catch (err) {
      setLogoError(err);
    } finally {
      setUploading(false);
    }
  }

  if (!info) return <><ErrorBanner error={error} />{!error && <Spinner />}</>;

  const logoSrc = info.hasLogo ? api.logoUrl(logoVersion) : null;
  const previewName = name.trim() || 'Your coaching';

  return (
    <>
      <PageHeader title="Settings" subtitle="Coaching details" />
      <ErrorBanner error={error} />
      {message && <Alert tone="ok" role="status" className="mb-4">{message}</Alert>}

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
        <Card title="Coaching name" icon="centres">
          <form onSubmit={saveName} noValidate className="space-y-5">
            <Field label="Coaching name" error={nameError}>
              <Input value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
            <div className="flex justify-end border-t border-disabled pt-4">
              <Button type="submit" loading={saving}>Save name</Button>
            </div>
          </form>
        </Card>

        <Card title="Logo" icon="image">
          <ImageUpload
            checker
            previewSrc={logoSrc}
            previewAlt="Current logo"
            emptyText="No logo yet."
            buttonLabel={info.hasLogo ? 'Replace logo' : 'Upload logo'}
            hint="PNG or JPEG, under 2 MB. A square logo on a plain or transparent background looks best."
            onChange={uploadLogo}
            busy={uploading}
            error={typeof logoError === 'string' ? logoError : logoError?.message}
          />
        </Card>

        <Card title="Preview" subtitle="How the name and logo appear at the top of every page." icon="dashboard" className="xl:col-span-2">
          <div className="overflow-hidden rounded-lg border border-disabled bg-hotlightgreen">
            <div className="flex h-16 items-center gap-3 border-b border-disabled bg-white px-4 shadow-[0_2px_6px_rgba(16,24,40,0.06)]">
              <Icon name="menu" className="h-6 w-6 text-black/60" />
              <BrandMark name={previewName} hasLogo={info.hasLogo} src={logoSrc || undefined} size={38} />
              <span className="truncate text-[17px] font-semibold">{previewName}</span>
            </div>
            <div className="h-10" aria-hidden="true" />
          </div>
        </Card>
      </div>

      <Alert tone="info" className="mt-6">
        The name and logo appear on the sign-in page and on every admission form created from now on. Admission forms already created keep the name and logo they had.
      </Alert>
    </>
  );
}

function SettingsPage() {
  return (
    <RequireRole roles={['superadmin']}>
      <SettingsContent />
    </RequireRole>
  );
}

export default function CoachingPage() {
  return <Shell><SettingsPage /></Shell>;
}
