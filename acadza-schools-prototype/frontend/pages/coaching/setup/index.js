import { useEffect, useState } from 'react';
import { RequireRole } from '@components/Coaching/RequireRole';
import { BatchForm } from '@components/Coaching/setup/BatchForm';
import { CentreForm } from '@components/Coaching/setup/CentreForm';
import { Alert, Badge, Button, Card, Checkbox, EmptyState, ErrorBanner, Field, Modal, PageHeader, Select, Spinner, Table } from '@components/Coaching/ui';
import { StatTile } from '@components/Coaching/dashboard/StatTile';
import { api } from '../../../coaching/services/endpoints';
import { academicYearOptions, formatINR } from '../../../coaching/utils/format';
import { scheduleLabel } from '../../../coaching/utils/teaching';
import Shell from '@components/Coaching/Shell';

const YEAR_OPTIONS = academicYearOptions();

function SetupContent() {
  const [centres, setCentres] = useState(null);
  const [teachers, setTeachers] = useState([]);
  const [batches, setBatches] = useState(null);
  const [centreFilter, setCentreFilter] = useState('');
  const [academicYear, setAcademicYear] = useState(YEAR_OPTIONS[1]);
  const [showInactive, setShowInactive] = useState(false);
  const [version, setVersion] = useState(0);
  const [error, setError] = useState(null);
  const [centreModal, setCentreModal] = useState(null); // { centre? } when open
  const [batchModal, setBatchModal] = useState(null); // { batch? } when open
  const [deleting, setDeleting] = useState(null);
  const [deleteError, setDeleteError] = useState(null);

  const reload = () => setVersion((v) => v + 1);

  useEffect(() => {
    let active = true;
    Promise.all([api.listCentres(), api.listUsers({ role: 'teacher' })])
      .then(([c, t]) => { if (active) { setCentres(c.centres); setTeachers(t.users.filter((u) => !u.isBlocked)); } })
      .catch((err) => { if (active) setError(err); });
    return () => { active = false; };
  }, [version]);

  useEffect(() => {
    let active = true;
    api.listBatches({ centreId: centreFilter, academicYear, isActive: showInactive ? undefined : true })
      .then((res) => { if (active) setBatches(res.batches); })
      .catch((err) => { if (active) setError(err); });
    return () => { active = false; };
  }, [centreFilter, academicYear, showInactive, version]);

  async function run(action) {
    setError(null);
    try {
      await action();
      reload();
    } catch (err) {
      setError(err.code === 'INVALID_TEACHER' ? { message: 'The teacher of this batch is blocked. Edit the batch and choose another teacher first.' } : err);
    }
  }

  async function confirmDelete() {
    setDeleteError(null);
    try {
      await api.deleteBatch(deleting._id);
      setDeleting(null);
      reload();
    } catch (err) {
      setDeleteError(err.code === 'BATCH_HAS_STUDENTS' ? { message: 'This batch has students or class records. Deactivate it instead.' } : err);
    }
  }

  const activeBadge = (on) => (on ? <Badge tone="ok" icon="check">Active</Badge> : <Badge tone="neutral">Inactive</Badge>);

  const centreColumns = [
    { key: 'name', label: 'Centre', render: (c) => (
      <>
        <span className="font-semibold">{c.name}</span>
        <br />
        <span className="text-xs text-muted">{c.address || '-'}</span>
      </>
    ) },
    { key: 'isActive', label: 'Status', render: (c) => activeBadge(c.isActive) },
    { key: 'actions', label: '', align: 'right', render: (c) => (
      <span className="inline-flex gap-3">
        <Button variant="link" size="sm" onClick={() => setCentreModal({ centre: c })}>Edit</Button>
        <Button variant="link" size="sm" onClick={() => run(() => api.updateCentre(c._id, { isActive: !c.isActive }))}>
          {c.isActive ? 'Deactivate' : 'Activate'}
        </Button>
      </span>
    ) },
  ];

  const batchColumns = [
    { key: 'name', label: 'Batch', render: (b) => <span className="whitespace-nowrap font-semibold">{b.name}</span> },
    { key: 'centre', label: 'Centre', render: (b) => <span className="whitespace-nowrap">{b.centre?.name || '-'}</span> },
    { key: 'course', label: 'Course', render: (b) => <Badge tone="brand">{b.course}</Badge> },
    { key: 'grade', label: 'Class' },
    { key: 'teacher', label: 'Teacher', render: (b) => <span className="whitespace-nowrap">{b.teacher?.name || '-'}</span> },
    { key: 'schedule', label: 'Schedule', render: (b) => {
      const label = scheduleLabel(b.schedule);
      return label ? <span className="block max-w-56 truncate" title={label}>{label}</span> : '-';
    } },
    { key: 'standardFee', label: 'Course fee', align: 'right', render: (b) => formatINR(b.standardFee) },
    { key: 'studentCount', label: 'Students', align: 'right' },
    { key: 'admittedCount', label: 'Admitted', align: 'right' },
    { key: 'isActive', label: 'Status', render: (b) => activeBadge(b.isActive) },
    { key: 'actions', label: '', align: 'right', render: (b) => (
      <span className="inline-flex gap-3 whitespace-nowrap">
        <Button variant="link" size="sm" onClick={() => setBatchModal({ batch: b })}>Edit</Button>
        <Button variant="link" size="sm" onClick={() => run(() => api.updateBatch(b._id, { isActive: !b.isActive }))}>
          {b.isActive ? 'Deactivate' : 'Activate'}
        </Button>
        <Button variant="dangerLink" size="sm" onClick={() => { setDeleteError(null); setDeleting(b); }}>Delete</Button>
      </span>
    ) },
  ];

  return (
    <>
      <PageHeader
        title="Centres and batches"
        subtitle="Manage centres, batches, fees and teachers"
      />
      <ErrorBanner error={error} />

      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatTile icon="centres" label="Centres" value={centres?.length ?? 0} />
        <StatTile icon="book" label="Batches" value={batches?.length ?? 0} hint="in the list below" />
        <StatTile icon="staff" label="Teachers" value={teachers.length} />
      </div>

      <div className="space-y-6">
        <Card
          title="Centres"
          icon="centres"
          actions={<Button icon="plus" onClick={() => setCentreModal({})}>Add centre</Button>}
          flush
        >
          {!centres ? <Spinner /> : centres.length === 0 ? (
            <div className="p-6"><EmptyState icon="centres" title="No centres yet. Add your first centre." /></div>
          ) : (
            <Table columns={centreColumns} rows={centres.map((c) => ({ ...c, id: c._id }))} />
          )}
        </Card>

        <Card
          title="Batches"
          icon="book"
          actions={<Button icon="plus" onClick={() => setBatchModal({})}>Add batch</Button>}
          flush
        >
          <div className="flex flex-wrap items-end gap-4 border-b border-disabled bg-hotlightgreen px-6 py-4 text-sm">
            <Field label="Centre">
              <Select value={centreFilter} onChange={(e) => setCentreFilter(e.target.value)} className="w-48">
                <option value="">All centres</option>
                {(centres || []).map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
              </Select>
            </Field>
            <Field label="Academic year">
              <Select value={academicYear} onChange={(e) => setAcademicYear(e.target.value)} className="w-40">
                {YEAR_OPTIONS.map((y) => <option key={y} value={y}>{y}</option>)}
              </Select>
            </Field>
            <Checkbox className="h-10" label="Show inactive" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} />
          </div>
          {!batches ? <Spinner /> : (
            <Table
              columns={batchColumns}
              rows={batches.map((b) => ({ ...b, id: b._id }))}
              empty="No batches for this year."
            />
          )}
        </Card>
      </div>

      <Modal open={!!centreModal} title={centreModal?.centre ? 'Edit centre' : 'Add centre'} onClose={() => setCentreModal(null)}>
        {centreModal && (
          <CentreForm
            centre={centreModal.centre}
            onCancel={() => setCentreModal(null)}
            onSaved={() => { setCentreModal(null); reload(); }}
          />
        )}
      </Modal>

      <Modal open={!!batchModal} title={batchModal?.batch ? 'Edit batch' : 'Add batch'} onClose={() => setBatchModal(null)} size="lg">
        {batchModal && centres && (
          <BatchForm
            batch={batchModal.batch}
            centres={centres}
            teachers={teachers}
            onCancel={() => setBatchModal(null)}
            onSaved={() => { setBatchModal(null); reload(); }}
          />
        )}
      </Modal>

      <Modal open={!!deleting} title="Delete batch" onClose={() => setDeleting(null)}>
        <Alert tone="warn" className="mb-4">Delete {deleting?.name}? This cannot be undone.</Alert>
        <ErrorBanner error={deleteError} />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setDeleting(null)}>Cancel</Button>
          <Button variant="danger" onClick={confirmDelete}>Delete batch</Button>
        </div>
      </Modal>
    </>
  );
}

function SetupPage() {
  return (
    <RequireRole roles={['superadmin']}>
      <SetupContent />
    </RequireRole>
  );
}

export default function CoachingPage() {
  return <Shell><SetupPage /></Shell>;
}
