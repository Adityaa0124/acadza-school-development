import { useState } from 'react';
import { Button, ErrorBanner, Field, Input, Select } from '@components/Coaching/ui';
import { api } from '../../../coaching/services/endpoints';
import { academicYearOptions, formatINR, parseRupees } from '../../../coaching/utils/format';
import { fieldErrorsFrom } from '../../../coaching/utils/setup';

const COURSES = ['JEE', 'NEET', 'Foundation'];
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const YEARS = academicYearOptions();

export function BatchForm({ batch, centres, teachers, onSaved, onCancel }) {
  const [centreId, setCentreId] = useState(batch?.centreId || centres[0]?._id || '');
  const [name, setName] = useState(batch?.name || '');
  const [academicYear, setAcademicYear] = useState(batch?.academicYear || YEARS[1]);
  const [course, setCourse] = useState(batch?.course || COURSES[0]);
  const [grade, setGrade] = useState(batch?.grade || '');
  const [coachingTeacherId, setTeacherId] = useState(batch?.coachingTeacherId || '');
  const [days, setDays] = useState(batch?.schedule?.days || []);
  const [time, setTime] = useState(batch?.schedule?.time || '');
  const [fee, setFee] = useState(batch ? formatINR(batch.standardFee).replace('₹', '') : '');
  const [errors, setErrors] = useState({});
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  const toggleDay = (day) => setDays((d) => (d.includes(day) ? d.filter((x) => x !== day) : [...d, day]));

  async function submit(e) {
    e.preventDefault();
    const next = {};
    if (!centreId) next.centreId = 'Choose a centre';
    if (!name.trim()) next.name = 'Enter the batch name';
    if (!grade.trim()) next.grade = 'Enter the class, e.g. 11';
    if (!coachingTeacherId) next.coachingTeacherId = 'Choose a teacher';
    const standardFee = parseRupees(fee);
    if (standardFee === null) next.standardFee = 'Enter whole rupees, e.g. 1,20,000';
    if (Object.keys(next).length) { setErrors(next); return; }

    setSaving(true); setError(null); setErrors({});
    const body = {
      name: name.trim(),
      course,
      grade: grade.trim(),
      coachingTeacherId,
      schedule: { days, time },
      standardFee,
    };
    try {
      if (batch) {
        await api.updateBatch(batch._id, body);
      } else {
        await api.createBatch({ ...body, centreId, academicYear });
      }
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
      <div className="grid grid-cols-2 gap-4">
        <Field label="Centre" error={errors.centreId}>
          <Select value={centreId} onChange={(e) => setCentreId(e.target.value)} disabled={!!batch}>
            <option value="">Choose a centre</option>
            {centres.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
          </Select>
        </Field>
        <Field label="Academic year" error={errors.academicYear}>
          <Select value={academicYear} onChange={(e) => setAcademicYear(e.target.value)} disabled={!!batch}>
            {YEARS.map((y) => <option key={y} value={y}>{y}</option>)}
          </Select>
        </Field>
        <Field label="Batch name" error={errors.name}>
          <Input value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Class" error={errors.grade}>
          <Input value={grade} onChange={(e) => setGrade(e.target.value)} />
        </Field>
        <Field label="Course" error={errors.course}>
          <Select value={course} onChange={(e) => setCourse(e.target.value)}>
            {COURSES.map((c) => <option key={c} value={c}>{c}</option>)}
          </Select>
        </Field>
        <Field label="Teacher" error={errors.coachingTeacherId}>
          <Select value={coachingTeacherId} onChange={(e) => setTeacherId(e.target.value)}>
            <option value="">Choose a teacher</option>
            {teachers.map((t) => <option key={t._id} value={t._id}>{t.name}</option>)}
          </Select>
        </Field>
      </div>

      <fieldset className="text-sm">
        <legend className="mb-1.5 font-semibold">Days</legend>
        <div className="flex flex-wrap gap-2">
          {DAYS.map((day) => {
            const on = days.includes(day);
            return (
              <label
                key={day}
                className={`flex items-center gap-2 rounded-md border px-3 py-2 font-medium transition-colors focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-primary ${on ? 'border-primary bg-primary-8 text-primary' : 'border-disabled bg-white hover:bg-hotlightgreen'}`}
              >
                <input type="checkbox" checked={on} onChange={() => toggleDay(day)} className="h-4 w-4" />
                {day}
              </label>
            );
          })}
        </div>
      </fieldset>

      <div className="grid grid-cols-2 gap-4">
        <Field label="Time" error={errors.schedule}>
          <Input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
        </Field>
        <Field label="Course fee (₹)" error={errors.standardFee} hint={batch ? 'Changing the fee applies to new admissions only. Students already registered keep their fee.' : undefined}>
          <Input value={fee} onChange={(e) => setFee(e.target.value)} placeholder="1,20,000" />
        </Field>
      </div>

      <div className="flex justify-end gap-2 border-t border-disabled pt-4">
        <Button variant="secondary" type="button" onClick={onCancel}>Cancel</Button>
        <Button type="submit" loading={saving}>Save batch</Button>
      </div>
    </form>
  );
}
