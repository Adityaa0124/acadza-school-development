import { useEffect, useState } from 'react';
import { api } from '../../../coaching/services/endpoints';
import { Checkbox, ErrorBanner, Field, ImageUpload, Input, Select } from '@components/Coaching/ui';
import { academicYearOptions, formatINR } from '../../../coaching/utils/format';

const PHOTO_MAX_BYTES = 2 * 1024 * 1024;
const RELATIONS = ['Mother', 'Father', 'Guardian', 'Other'];

export function StudentDetailsForm({ value, onChange, errors = {}, showBatch = false, role }) {
  const [centres, setCentres] = useState([]);
  const [batches, setBatches] = useState([]);
  const [loadError, setLoadError] = useState(null);
  const [photoError, setPhotoError] = useState('');
  const [previewUrl, setPreviewUrl] = useState(null);
  const isOwner = role === 'superadmin';

  const set = (patch) => onChange({ ...value, ...patch });
  // A new centre or year makes the chosen batch wrong, so clear it.
  const setScope = (patch) => onChange({ ...value, batchId: '', ...patch });

  useEffect(() => {
    if (!showBatch || !isOwner) return undefined;
    let active = true;
    api.listCentres()
      .then((res) => { if (active) setCentres(res.centres); })
      .catch((e) => { if (active) setLoadError(e); });
    return () => { active = false; };
  }, [showBatch, isOwner]);

  useEffect(() => {
    if (!showBatch || (isOwner && !value.centreId)) {
      setBatches([]);
      return undefined;
    }
    let active = true;
    const query = { academicYear: value.academicYear, isActive: true };
    if (isOwner) query.centreId = value.centreId;
    api.listBatches(query)
      .then((res) => { if (active) setBatches(res.batches); })
      .catch((e) => { if (active) setLoadError(e); });
    return () => { active = false; };
  }, [showBatch, isOwner, value.academicYear, value.centreId]);

  useEffect(() => {
    if (!value.photoFile) {
      setPreviewUrl(null);
      return undefined;
    }
    const url = URL.createObjectURL(value.photoFile);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [value.photoFile]);

  const pickPhoto = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > PHOTO_MAX_BYTES) {
      setPhotoError('Photo must be 2 MB or smaller.');
      e.target.value = '';
      return;
    }
    setPhotoError('');
    set({ photoFile: file });
  };

  return (
    <div className="space-y-6">
      {loadError && <ErrorBanner error={loadError} />}

      <Section title="Parent / guardian">
        <Field label="Parent mobile *" error={errors.parentPhone}>
          <Input inputMode="tel" value={value.parentPhone} onChange={(e) => set({ parentPhone: e.target.value })} />
        </Field>
        <Field label="Parent / guardian name *" error={errors.parentName}>
          <Input value={value.parentName} onChange={(e) => set({ parentName: e.target.value })} />
        </Field>
        <Field label="Relation *" error={errors.parentRelation}>
          <Select value={value.parentRelation} onChange={(e) => set({ parentRelation: e.target.value })}>
            <option value="">Choose</option>
            {RELATIONS.map((r) => <option key={r} value={r}>{r}</option>)}
          </Select>
        </Field>
        <div className="space-y-3 md:pt-7">
          <Checkbox
            label="WhatsApp same as parent mobile"
            checked={value.sameWhatsapp}
            onChange={(e) => set({ sameWhatsapp: e.target.checked })}
          />
          {!value.sameWhatsapp && (
            <Field label="WhatsApp number *" error={errors.parentWhatsapp}>
              <Input inputMode="tel" value={value.parentWhatsapp} onChange={(e) => set({ parentWhatsapp: e.target.value })} />
            </Field>
          )}
        </div>
      </Section>

      <Section title="Student">
        <Field label="Student name *" error={errors.name}>
          <Input value={value.name} onChange={(e) => set({ name: e.target.value })} />
        </Field>
        <Field label="Date of birth" error={errors.dob}>
          <Input type="date" value={value.dob} onChange={(e) => set({ dob: e.target.value })} />
        </Field>
        <Field label="Class *" error={errors.grade}>
          <Input value={value.grade} onChange={(e) => set({ grade: e.target.value })} />
        </Field>
        <Field label="School" error={errors.school}>
          <Input value={value.school} onChange={(e) => set({ school: e.target.value })} />
        </Field>
        <Field label="Student mobile" error={errors.phone}>
          <Input inputMode="tel" value={value.phone} onChange={(e) => set({ phone: e.target.value })} />
        </Field>
        <Field label="Email" error={errors.email}>
          <Input type="email" value={value.email} onChange={(e) => set({ email: e.target.value })} />
        </Field>
      </Section>

      {showBatch && (
        <>
          <Section title="Photo" single>
            <ImageUpload
              shape="portrait"
              previewSrc={previewUrl}
              previewAlt="Photo preview"
              emptyText="No photo"
              buttonLabel={previewUrl ? 'Choose another photo' : 'Choose photo'}
              hint="PNG or JPEG, 2 MB or smaller. Optional."
              onChange={pickPhoto}
              error={photoError}
            />
          </Section>

          <Section title="Batch" columns={3}>
            <Field label="Academic year *" error={errors.academicYear}>
              <Select value={value.academicYear} onChange={(e) => setScope({ academicYear: e.target.value })}>
                {academicYearOptions().map((y) => <option key={y} value={y}>{y}</option>)}
              </Select>
            </Field>
            {isOwner && (
              <Field label="Centre *" error={errors.centreId}>
                <Select value={value.centreId} onChange={(e) => setScope({ centreId: e.target.value })}>
                  <option value="">Choose centre</option>
                  {centres.filter((c) => c.isActive).map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
                </Select>
              </Field>
            )}
            <Field label="Batch *" error={errors.batchId}>
              <Select value={value.batchId} onChange={(e) => set({ batchId: e.target.value })}>
                <option value="">Choose batch</option>
                {batches.map((b) => (
                  <option key={b._id} value={b._id}>{`${b.name} — ${formatINR(b.standardFee)}`}</option>
                ))}
              </Select>
            </Field>
          </Section>
        </>
      )}
    </div>
  );
}

function Section({ title, children, single = false, columns = 2 }) {
  const grid = single ? '' : columns === 3 ? 'grid gap-4 md:grid-cols-3' : 'grid gap-4 md:grid-cols-2';
  return (
    <fieldset className="border-t border-disabled pt-5 first:border-t-0 first:pt-0">
      <legend className="float-left mb-4 w-full text-xs font-semibold uppercase tracking-wide text-muted">{title}</legend>
      <div className={`clear-left ${grid}`}>{children}</div>
    </fieldset>
  );
}
