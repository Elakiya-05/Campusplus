import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Plus, Upload, Wrench } from 'lucide-react';
import { StatusBadge } from '../../components/common/Badge';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { EmptyState } from '../../components/common/EmptyState';
import { Modal } from '../../components/common/Modal';
import { Pagination } from '../../components/common/Pagination';
import { Skeleton } from '../../components/common/Skeleton';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { maintenanceService } from '../../services/maintenance.service';
import { resourcesService } from '../../services/resources.service';
import { usersService } from '../../services/users.service';
import { extractErrorMessage } from '../../utils/errors';
import { formatDateTime } from '../../utils/formatters';
import { isAdmin } from '../../utils/permissions';

const PRIORITIES = ['low', 'medium', 'high', 'critical'];
const STATUSES = ['open', 'assigned', 'in_progress', 'resolved'];
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_SIZE = 5 * 1024 * 1024;

export function MaintenancePage() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const adminUser = isAdmin(user);

  const [requests, setRequests] = useState([]);
  const [meta, setMeta] = useState(null);
  const [resources, setResources] = useState([]);
  const [staffUsers, setStaffUsers] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  // Report modal
  const [reportOpen, setReportOpen] = useState(false);
  const [form, setForm] = useState({
    resourceId: '',
    title: '',
    description: '',
    priority: 'medium',
    blocksResource: false,
  });
  const [imageFile, setImageFile] = useState(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [affectedWarning, setAffectedWarning] = useState(0);

  // Admin edit modal
  const [editTarget, setEditTarget] = useState(null);
  const [editForm, setEditForm] = useState({
    status: 'open',
    priority: 'medium',
    assignedTo: '',
    blocksResource: false,
    resolutionNotes: '',
  });

  const loadMaintenance = useCallback(async () => {
    setLoading(true);
    try {
      const data = await maintenanceService.list({
        page,
        limit: 10,
        status: statusFilter,
        priority: priorityFilter,
      });
      setRequests(data.maintenanceRequests || []);
      setMeta(data.meta);
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, priorityFilter]);

  useEffect(() => {
    loadMaintenance();
  }, [loadMaintenance]);

  useEffect(() => {
    resourcesService.list({ page: 1, limit: 100 }).then((d) => setResources(d.resources || []));
    if (adminUser) {
      usersService.list({ page: 1, limit: 100 }).then((d) => setStaffUsers(d.users || []));
    }
  }, [adminUser]);

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) {
      setImageFile(null);
      return;
    }
    if (!ALLOWED_TYPES.includes(file.type)) {
      addToast({
        title: 'Unsupported file type',
        message: 'Only JPEG, PNG, and WebP images are allowed.',
        type: 'error',
      });
      e.target.value = '';
      return;
    }
    if (file.size > MAX_SIZE) {
      addToast({
        title: 'File too large',
        message: 'Image must be 5MB or smaller.',
        type: 'error',
      });
      e.target.value = '';
      return;
    }
    setImageFile(file);
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setUploadProgress(0);
    setAffectedWarning(0);

    try {
      const fd = new FormData();
      fd.append('resourceId', form.resourceId);
      fd.append('title', form.title);
      fd.append('description', form.description);
      fd.append('priority', form.priority);
      fd.append('blocksResource', String(form.blocksResource));
      if (imageFile) {
        fd.append('image', imageFile);
      }

      const res = await maintenanceService.create(fd, (evt) => {
        if (evt.total) {
          setUploadProgress(Math.round((evt.loaded * 100) / evt.total));
        }
      });

      if (res.affectedApprovedBookingsCount > 0) {
        setAffectedWarning(res.affectedApprovedBookingsCount);
      }

      addToast({
        title: 'Maintenance reported',
        message:
          res.affectedApprovedBookingsCount > 0
            ? `Note: ${res.affectedApprovedBookingsCount} existing approved booking(s) remain active.`
            : 'Issue logged successfully.',
        type: 'success',
      });

      setReportOpen(false);
      setForm({
        resourceId: '',
        title: '',
        description: '',
        priority: 'medium',
        blocksResource: false,
      });
      setImageFile(null);
      await loadMaintenance();
    } catch (err) {
      addToast({ title: 'Report failed', message: extractErrorMessage(err), type: 'error' });
    } finally {
      setSubmitting(false);
      setUploadProgress(0);
    }
  };

  const openEditModal = (item) => {
    setEditTarget(item);
    setEditForm({
      status: item.status,
      priority: item.priority,
      assignedTo: item.assignedTo?._id || '',
      blocksResource: Boolean(item.blocksResource),
      resolutionNotes: item.resolutionNotes || '',
    });
  };

  const handleUpdate = async (e) => {
    e.preventDefault();
    if (!editTarget) return;
    setSubmitting(true);
    try {
      await maintenanceService.update(editTarget._id, {
        status: editForm.status,
        priority: editForm.priority,
        assignedTo: editForm.assignedTo || null,
        blocksResource: editForm.blocksResource,
        resolutionNotes: editForm.resolutionNotes,
      });
      addToast({ title: 'Maintenance updated', type: 'success' });
      setEditTarget(null);
      await loadMaintenance();
    } catch (err) {
      addToast({ title: 'Update failed', message: extractErrorMessage(err), type: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-100">Maintenance & Issues</h1>
          <p className="mt-1 text-sm text-slate-400">
            Report equipment damage, upload photos, and track repair resolution.
          </p>
        </div>
        <Button onClick={() => setReportOpen(true)}>
          <Plus className="h-4 w-4" />
          Report Issue
        </Button>
      </div>

      {affectedWarning > 0 && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
          <p>
            {affectedWarning} existing approved booking(s) on this resource were preserved and not
            automatically cancelled. Admins should coordinate directly with affected users.
          </p>
        </div>
      )}

      <Card className="p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:w-1/2">
          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-slate-700 bg-[#1B2433] px-3 py-2 text-sm text-slate-100 focus-ring"
          >
            <option value="">All Statuses</option>
            {STATUSES.map((s) => (
              <option key={s} value={s} className="capitalize">
                {s.replace('_', ' ')}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by priority"
            value={priorityFilter}
            onChange={(e) => {
              setPriorityFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-slate-700 bg-[#1B2433] px-3 py-2 text-sm text-slate-100 focus-ring"
          >
            <option value="">All Priorities</option>
            {PRIORITIES.map((p) => (
              <option key={p} value={p} className="capitalize">
                {p}
              </option>
            ))}
          </select>
        </div>
      </Card>

      {loading ? (
        <Skeleton className="h-64 w-full" />
      ) : requests.length === 0 ? (
        <EmptyState
          icon={Wrench}
          title="No maintenance requests"
          description="No issues match the selected filters."
        />
      ) : (
        <div className="space-y-3">
          {requests.map((item) => (
            <Card key={item._id} className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-semibold text-slate-100">{item.title}</h2>
                    <StatusBadge status={item.priority} />
                    <StatusBadge status={item.status} />
                    {item.blocksResource && (
                      <span className="rounded-full border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 text-[10px] font-medium text-rose-300">
                        Blocks Bookings
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-cyan-400">
                    {item.resource?.name} ({item.resource?.code})
                  </p>
                  <p className="text-sm text-slate-300">{item.description}</p>
                  <p className="text-xs text-slate-500">
                    Reported by {item.reportedBy?.name} · {formatDateTime(item.createdAt)}
                    {item.assignedTo ? ` · Assigned to ${item.assignedTo.name}` : ''}
                  </p>
                  {item.resolutionNotes && (
                    <p className="mt-2 rounded-lg border border-emerald-500/20 bg-emerald-500/5 px-3 py-2 text-xs text-emerald-300">
                      Resolution: {item.resolutionNotes}
                    </p>
                  )}
                </div>

                {adminUser && (
                  <Button size="sm" variant="secondary" onClick={() => openEditModal(item)}>
                    Manage
                  </Button>
                )}
              </div>
            </Card>
          ))}
          <Pagination meta={meta} onPageChange={setPage} />
        </div>
      )}

      <Modal open={reportOpen} onClose={() => setReportOpen(false)} title="Report Maintenance Issue">
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label htmlFor="mnt-resource" className="block text-xs font-medium text-slate-300">
              Resource
            </label>
            <select
              id="mnt-resource"
              required
              value={form.resourceId}
              onChange={(e) => setForm((f) => ({ ...f, resourceId: e.target.value }))}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-[#1B2433] px-3 py-2 text-sm text-slate-100 focus-ring"
            >
              <option value="">Select a resource...</option>
              {resources.map((r) => (
                <option key={r._id} value={r._id}>
                  {r.name} ({r.code})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="mnt-title" className="block text-xs font-medium text-slate-300">
              Issue Title
            </label>
            <input
              id="mnt-title"
              type="text"
              required
              minLength={3}
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              placeholder="e.g., Projector lamp flickering"
              className="mt-1 w-full rounded-lg border border-slate-700 bg-[#1B2433] px-3 py-2 text-sm text-slate-100 focus-ring"
            />
          </div>

          <div>
            <label htmlFor="mnt-desc" className="block text-xs font-medium text-slate-300">
              Description
            </label>
            <textarea
              id="mnt-desc"
              required
              minLength={5}
              rows={3}
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-[#1B2433] p-3 text-sm text-slate-100 focus-ring"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="mnt-priority" className="block text-xs font-medium text-slate-300">
                Priority
              </label>
              <select
                id="mnt-priority"
                value={form.priority}
                onChange={(e) => setForm((f) => ({ ...f, priority: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-[#1B2433] px-3 py-2 text-sm text-slate-100 focus-ring"
              >
                {PRIORITIES.map((p) => (
                  <option key={p} value={p} className="capitalize">
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <label htmlFor="mnt-blocks" className="mt-6 flex items-center gap-2 text-xs text-slate-300">
              <input
                id="mnt-blocks"
                type="checkbox"
                checked={form.blocksResource}
                onChange={(e) => setForm((f) => ({ ...f, blocksResource: e.target.checked }))}
                className="h-4 w-4 rounded border-slate-600 bg-[#1B2433] text-cyan-500"
              />
              Blocks resource usage
            </label>
          </div>

          <div>
            <label htmlFor="mnt-image" className="block text-xs font-medium text-slate-300">
              Optional Photo (JPEG/PNG/WebP, max 5MB)
            </label>
            <label className="mt-1 flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-slate-700 bg-[#1B2433]/60 px-3 py-2.5 text-xs text-slate-300 hover:border-cyan-500/50">
              <Upload className="h-4 w-4 text-cyan-400" />
              <span>{imageFile ? imageFile.name : 'Choose an image file...'}</span>
              <input id="mnt-image" type="file" accept="image/jpeg,image/png,image/webp" onChange={handleFileChange} className="sr-only" />
            </label>
            {uploadProgress > 0 && (
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full bg-cyan-500 transition-all"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setReportOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={submitting}>
              Submit Report
            </Button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(editTarget)} onClose={() => setEditTarget(null)} title="Manage Maintenance Request">
        <form onSubmit={handleUpdate} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="mnt-edit-status" className="block text-xs font-medium text-slate-300">Status</label>
              <select
                id="mnt-edit-status"
                value={editForm.status}
                onChange={(e) => setEditForm((f) => ({ ...f, status: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-[#1B2433] px-3 py-2 text-sm text-slate-100"
              >
                {STATUSES.map((s) => (
                  <option key={s} value={s} className="capitalize">
                    {s.replace('_', ' ')}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="mnt-edit-priority" className="block text-xs font-medium text-slate-300">Priority</label>
              <select
                id="mnt-edit-priority"
                value={editForm.priority}
                onChange={(e) => setEditForm((f) => ({ ...f, priority: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-[#1B2433] px-3 py-2 text-sm text-slate-100"
              >
                {PRIORITIES.map((p) => (
                  <option key={p} value={p} className="capitalize">
                    {p}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="mnt-edit-assignee" className="block text-xs font-medium text-slate-300">Assign To</label>
            <select
              id="mnt-edit-assignee"
              value={editForm.assignedTo}
              onChange={(e) => setEditForm((f) => ({ ...f, assignedTo: e.target.value }))}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-[#1B2433] px-3 py-2 text-sm text-slate-100"
            >
              <option value="">Unassigned</option>
              {staffUsers.map((u) => (
                <option key={u._id} value={u._id}>
                  {u.name} ({u.role})
                </option>
              ))}
            </select>
          </div>

          <label htmlFor="mnt-edit-blocks" className="flex items-center gap-2 text-xs text-slate-300">
            <input
              id="mnt-edit-blocks"
              type="checkbox"
              checked={editForm.blocksResource}
              onChange={(e) => setEditForm((f) => ({ ...f, blocksResource: e.target.checked }))}
              className="h-4 w-4 rounded border-slate-600 bg-[#1B2433] text-cyan-500"
            />
            Blocks resource bookings
          </label>

          <div>
            <label htmlFor="mnt-edit-notes" className="block text-xs font-medium text-slate-300">Resolution Notes</label>
            <textarea
              id="mnt-edit-notes"
              rows={3}
              value={editForm.resolutionNotes}
              onChange={(e) => setEditForm((f) => ({ ...f, resolutionNotes: e.target.value }))}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-[#1B2433] p-3 text-sm text-slate-100"
            />
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setEditTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" loading={submitting}>
              Save Update
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
